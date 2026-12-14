// 版が「良い版」の条件を満たすかを決め、印(git タグ known-good/<版>)に添える文を作る(2026-12-14)。
// 追憶のきらめき scripts/known-good.mjs の形をそのまま移した。
//
// ■ 良い版の条件(全部そろったときだけ印を付ける)
//   ・main に入り、本番デプロイの照合(deploy-verify)が通っている … known-good.yml がそれを待ってから動く
//   ・本番が測りたい版そのもので、X 共有カードの症状が全部測れている(1つでも未測定なら付けない)
//   ・正解と違うカード 0件・結果が出ない 0件・開けない共有ページ 0件
// 線の正本は scripts/measure-ogp.mjs の OGP_BUDGET。ここは線を持たない。
//
// ■ 版の名前
//   <package.json の version>-<コミット7桁>(例 1.0.2-917fe01)。Web は main ごとに本番へ出るので、
//   アプリの版だけでは区別できない。
//
// ■ 印の使い方
//   戻す: git checkout known-good/<版>
//   原因を探す: 良い印と悪い版の間を git bisect で二分する
//   印は動かさない(同じ名前が既にあれば付け直さない)。印が無い版は「悪い版」ではなく「条件を確かめられなかった版」。
//
// 使い方: node scripts/known-good.mjs --ogp .artifacts/ogp.json --version 1.0.2-917fe01 --sha <コミット> [--body <出力先.md>]
// 終了コード: 0=良い版 / 1=条件を満たさない / 2=測れていない(結果のファイルが無い・未測定の数がある)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OGP_BUDGET, judge } from './measure-ogp.mjs';

/**
 * @param {any} ogp measure-ogp.mjs が書いた JSON
 * @param {string} [sha] 印を付けたいコミット。JSON の本番の版と違えば測れていない扱い
 * @returns {{ ok: boolean, unmeasured: boolean, reasons: string[] }}
 */
export function knownGoodVerdict(ogp, sha) {
  if (!ogp || typeof ogp !== 'object' || !ogp.summary) {
    return { ok: false, unmeasured: true, reasons: ['共有カードの症状の結果が無い'] };
  }
  const reasons = [];
  let unmeasured = false;
  if (ogp.unmeasuredReason) { unmeasured = true; reasons.push(ogp.unmeasuredReason); }
  if (!ogp.measuredSha || (sha && ogp.measuredSha !== sha)) { unmeasured = true; reasons.push(`測った版(${String(ogp.measuredSha).slice(0, 7)})が印の版(${String(sha).slice(0, 7)})と違う`); }
  for (const [key, b] of Object.entries(OGP_BUDGET)) {
    const value = ogp.summary[key]?.value;
    const verdict = judge(key, value);
    if (verdict === 'na') { unmeasured = true; reasons.push(`${b.label}を測れていない`); }
    else if (verdict === 'bad') reasons.push(`${b.label}が ${value}${b.unit}(線は ${b.bad}${b.unit} まで)`);
  }
  return { ok: reasons.length === 0, unmeasured, reasons };
}

/** 版の名前。<アプリの版>-<コミット7桁> */
export function versionName(appVersion, sha) {
  return `${appVersion}-${String(sha).slice(0, 7)}`;
}

/** 印に添える文。数字と測った条件だけを書く(合否の言葉は足さない)。 */
export function knownGoodBody(ogp, { version, sha }) {
  const lines = [
    `版 ${version}(${sha})で、本番デプロイの照合が通り、X 共有カードの症状${Object.keys(OGP_BUDGET).length}項目が全部測れて、止める線を超えなかった。`,
    '',
    `測り方: ${ogp.instrument || 'measure-ogp'}・${ogp.base}・${ogp.runs}回の中央値・${ogp.measuredAt}`,
    '',
    '| 症状 | 中央値 | 各回 |',
    '|---|---|---|',
  ];
  for (const [key, b] of Object.entries(OGP_BUDGET)) {
    const s = ogp.summary[key];
    lines.push(`| ${b.label} | ${s.value}${b.unit} | ${s.runs.join(' / ')} |`);
  }
  const t = ogp.times?.renderMs;
  if (t && Number.isFinite(t.value)) lines.push('', `注意止まり: 地図カードを描く時間 ${t.value}ms(揺れ幅 ${t.spread}ms・${t.runs.join(' / ')})`);
  lines.push('', `戻すとき: 追従先を固定する \`node scripts/follow-target.mjs --pin known-good/${version} --reason "<理由>"\`(PR でマージすると本番がこの版に戻る)`);
  return lines.join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opt = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
  let ogp = null;
  try { ogp = JSON.parse(readFileSync(opt('--ogp') || '.artifacts/ogp.json', 'utf8')); } catch { /* 無い=測れていない */ }
  const sha = opt('--sha') || '';
  const v = knownGoodVerdict(ogp, sha || undefined);
  if (!v.ok) {
    console.log(`[known-good] 印を付けない: ${v.reasons.join('・')}`);
    process.exit(v.unmeasured ? 2 : 1);
  }
  const body = knownGoodBody(ogp, { version: opt('--version') || '', sha });
  if (opt('--body')) writeFileSync(opt('--body'), `${body}\n`);
  console.log(`[known-good] 良い版の条件を満たした\n${body}`);
}
