/** bisect-judge.mjs — git bisect run に渡す判定。今いるコミットで試験を走らせ、0(良い)/1(悪い)/125(測れない・境界)で終わる。
 *  追憶のきらめき scripts/bisect-judge.mjs の形をそのまま移した(2026-12-14)。
 *
 *  使い方(手元):
 *    mkdir -p .bisect-tools/tests/__tests__ && cp scripts/bisect-judge.mjs .bisect-tools/
 *    cp __tests__/x.test.ts .bisect-tools/tests/__tests__/x.test.ts.copy
 *    git bisect start --first-parent <悪い版> <良い版(known-good/<版>)>
 *    git bisect run node .bisect-tools/bisect-judge.mjs --test __tests__/x.test.ts --needs lib/x.ts
 *  GitHub では .github/workflows/bisect.yml(手動起動)が同じことをする。
 *
 *  決まり:
 *  ・試験は今の版のものを .bisect-tools/ に写して使う(古いコミットには試験が無い・違う試験の結果は比べない)。
 *  ・依存(pnpm-lock.yaml)が変わるコミットでは入れ直す(--no-install で省く)。入れられないコミットは 125。
 *  ・試験が要るファイル(--needs)がまだ無いコミットは 125(飛ばす)。悪いとは言わない。
 *  ・終わったら追跡ファイルを元に戻す(次のコミットへ移れなくなるのを防ぐ)。
 *  ・本番の数(scripts/measure-ogp.mjs)は、コミットごとに本番へ出さないと測れないので、ここでは使わない。
 *    共有カードが退化したら、その症状を再現する試験を書いて --test で探す。 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOOD = 0;
export const BAD = 1;
export const SKIP = 125;

/** 試験の終了コード → 判定。試験を始められなかった(--needs が無い・依存が入らない)は呼ぶ側で SKIP にする。 */
export function verdictFromTest(code) {
  return code === 0 ? GOOD : BAD;
}

export function parse(argv) {
  const value = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  return { test: value('--test'), needs: value('--needs'), install: !argv.includes('--no-install') };
}

function run(command, args, env = {}) {
  const r = spawnSync(command, args, { stdio: 'inherit', env: { ...process.env, ...env }, shell: process.platform === 'win32' });
  return r.status ?? 1;
}

/** 依存が今入っているものと違うコミットでは入れ直す。 */
function ensureDependencies() {
  const lock = readFileSync('pnpm-lock.yaml', 'utf8');
  const mark = 'node_modules/.bisect-lock';
  if (existsSync(mark) && readFileSync(mark, 'utf8') === lock) return true;
  if (run('pnpm', ['install', '--frozen-lockfile']) !== 0) return false;
  mkdirSync('node_modules', { recursive: true });
  copyFileSync('pnpm-lock.yaml', mark);
  return true;
}

function judge(options) {
  if (!options.test) throw new Error('--test <試験ファイル> を指定してください。');
  if (options.needs && !existsSync(options.needs)) { console.log(`[bisect] ${options.needs} がまだ無いコミット → 飛ばす`); return SKIP; }
  if (options.install && !ensureDependencies()) { console.log('[bisect] 依存を入れられない → 飛ばす'); return SKIP; }
  // 今の版の試験を、元と同じ場所に置いて走らせる(別の場所に置くと試験の中の相対 import が外れる)。
  const here = dirname(fileURLToPath(import.meta.url));
  const tracked = run('git', ['ls-files', '--error-unmatch', options.test]) === 0;
  mkdirSync(dirname(options.test), { recursive: true });
  // 写しは .copy を付けて置いてある(.test.ts のままだと vitest が写しのほうも拾う)。
  copyFileSync(join(here, 'tests', `${options.test}.copy`), options.test);
  const code = run('npx', ['vitest', 'run', options.test]);
  if (!tracked) rmSync(options.test, { force: true }); // 追跡ファイルは最後の git checkout が戻す
  const v = verdictFromTest(code);
  console.log(`[bisect] 試験 ${options.test} → ${v === GOOD ? '良い' : '悪い'}`);
  return v;
}

if (process.argv[1] && basename(process.argv[1]) === 'bisect-judge.mjs' && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let code = SKIP;
  try { code = judge(parse(process.argv.slice(2))); }
  catch (e) { console.error(e.message); code = 128; /* 使い方の間違いは bisect を止める */ }
  finally { run('git', ['checkout', '--', '.']); }
  process.exit(code);
}
