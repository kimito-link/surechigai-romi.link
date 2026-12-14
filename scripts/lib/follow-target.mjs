/** follow-target.mjs — 本番がどの版を追うかの設定1か所(2026-12-14、追憶のきらめき scripts/lib/follow-target.mjs の形)。
 *  普段は main(設定ファイルが無い)。戻すときだけ known-good/<版> のタグに固定する。
 *  置き場はリポ直下の follow-target.json。main は保護されているので、固定も再開も PR で入れる
 *  (マージすると deploy-vercel.yml が走り、固定先の版を本番に出す)。
 *  読むのは .github/workflows/deploy-vercel.yml(scripts/follow-target.mjs resolve)、書くのは scripts/follow-target.mjs だけ。 */
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

export const FOLLOW_FILE = 'follow-target.json';
const PIN = /^known-good\/(\d+\.\d+\.\d+-[0-9a-f]{7})$/;

/** 戻せる一番古いコミット(known-good のタグか 40桁の sha)。DB の形を壊す変更(列の削除・名前変え)を入れたら、
 *  その変更が入った最初の良い版をここに書く。古いコードは新しい形の DB を読めないので、それより前へは固定させない。'' = 下限なし。 */
export const REVERT_FLOOR = '';
/** DB のマイグレーションの数。follow-target のテストが drizzle/migrations と突き合わせる(増やしたら REVERT_FLOOR を見直す)。 */
export const DB_MIGRATIONS = 10;

/** 固定先の書き方を確かめ、版を取り出す。known-good のタグ以外には固定できない。 */
export function pinVersion(ref) {
  const m = PIN.exec(String(ref || ''));
  if (!m) throw new Error(`固定できるのは known-good/<版> のタグだけです(例 known-good/1.0.2-ee2e3e8): ${ref}`);
  return m[1];
}

/** 今の追従先。設定が無ければ main。壊れた設定は main 扱いにせず止める(気づかず最新へ進めない)。 */
export function readFollowTarget(root = '.') {
  const file = resolve(root, FOLLOW_FILE);
  if (!existsSync(file)) return { ref: 'main' };
  let saved;
  try { saved = JSON.parse(readFileSync(file, 'utf8')); }
  catch { throw new Error(`追従先の設定が読めません: ${file}`); }
  return { ref: saved.ref, version: pinVersion(saved.ref), reason: String(saved.reason || ''), at: String(saved.at || '') };
}

export function pinFollowTarget(root, ref, reason, now = new Date()) {
  const version = pinVersion(ref);
  if (!String(reason || '').trim()) throw new Error('固定する理由を --reason で書いてください。');
  const target = { ref, version, reason: String(reason).trim(), at: now.toISOString() };
  writeFileSync(resolve(root, FOLLOW_FILE), `${JSON.stringify(target, null, 2)}\n`);
  return target;
}

export function resumeFollowTarget(root = '.') {
  rmSync(resolve(root, FOLLOW_FILE), { force: true });
  return { ref: 'main' };
}
