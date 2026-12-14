// X 共有カード(OGP)の症状を数える計器(2026-12-14)。追憶のきらめき scripts/measure-feel.mjs の形をそのまま移した。
//
// ■ なぜこの場所か
//   「前は動いていたのに壊れた」が一番多い場所。地図カードが紺の文字カード・夜景に化ける退化が
//   10/24(023b405)・12/01(/s/YgK3MvrGsXcz)・12/10(初めての場所で夜景を凍結)と3回起きた。
//   正解は CLAUDE.md ディレクティブ 0.7: 地図全面＋ピン＋「〇〇にいるよ」＋左上バッジ。
//
// ■ 何を数えるか(症状だけ。全部 0 が合格)
//   wrongCards … 正解と違う: 紺の文字カード・夜景・既定画像(og-default.png)・x-og-map が 1 でない
//   noResult   … 結果が出ない: 時間切れ・200 以外・画像でない
//   unopenable … 開けない: 共有ページが 200 でない・og:image が無い
//   時間(ms)は記録するだけで、合否には使わない(注意止まり)。
//   地図カードを描く時間は同じ版を5回測り、中央値と揺れ幅(最大−最小)を出す。前の良い版との差が
//   揺れ幅より小さいときは「揺れの内」とだけ言い、速くなった・遅くなったとは言わない(timeChange)。
//
// ■ 未測定
//   本番に届かない・本番の版が測りたい版と違う・1回でも測れなかった回がある → 数を入れず null(未測定)。
//   未測定の版に known-good の印は付かない(scripts/known-good.mjs)。
//
// ■ 見ていないこと(限界)
//   ラベルの文字・ピンの位置は読まない。色の割合で「地図か、禁止の2種(紺の文字カード・夜景)か」だけを見る。
//   scripts/qa/check-ogp-renders.mjs(0バイト・寸法を見る。座標なし=夜景が正解の分岐も含む)とは役目が違うので別に置く。
//
// 使い方: node scripts/measure-ogp.mjs --sha <測る版のコミット> [--base https://surechigai.kimito.link] [--runs 5] [--out .artifacts/ogp.json] [--prev <前の良い版の JSON>]
//   今の本番を測るとき: --sha "$(curl -s https://surechigai.kimito.link/version.json | jq -r .commitSha)"
// 終了コード: 0=症状 0 / 1=症状あり / 2=未測定
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 線。全部症状なので good も bad も 0(1つでもあれば赤)。 */
export const OGP_BUDGET = Object.freeze({
  wrongCards: { label: '正解と違うカード', unit: '件', good: 0, bad: 0 },
  noResult: { label: '結果が出ない', unit: '件', good: 0, bad: 0 },
  unopenable: { label: '開けない共有ページ', unit: '件', good: 0, bad: 0 },
});

/** 時間(注意止まり)。回ごとに、描画5か所の時間の中央値を取る。 */
export const OGP_TIMES = Object.freeze({
  renderMs: { label: '地図カードを描く時間', unit: 'ms' },
});

/** 測る場所。正解はどれも「地図カード」。 */
export const OGP_CASES = Object.freeze({
  // /api/og を直に描かせる。版ごと・回ごとに _m を変えて CDN の写しではなく今の版に描かせる。
  render: [
    { name: '東京駅', lat: 35.6812, lng: 139.7671, area: '東京駅', pref: '東京都' },
    { name: '諏訪市', lat: 36.0393, lng: 138.1137, area: '諏訪市', pref: '長野県' },
    { name: '岡谷市', lat: 36.0669, lng: 138.0494, area: '岡谷市', pref: '長野県' },
    { name: '那覇', lat: 26.2124, lng: 127.6809, area: '那覇市', pref: '沖縄県' },
    { name: '札幌', lat: 43.0687, lng: 141.3508, area: '札幌市', pref: '北海道' },
  ],
  // X と同じ入り方で共有ページを開き、og:image を取って見る(リポに既出の実在の /u/)。
  page: ['/u/TGszTcz7stEb', '/u/YutsbacFpeJ4', '/u/kJgGFUHuBppe'],
});

const TIMEOUT_MS = 10_000;

/**
 * 結果に書く理由は、この一覧の決まった文だけにする(2026-12-14)。
 * 本番の応答(本文・ヘッダ・エラー文)をそのまま JSON や Summary に書かない。
 * 応答に何が入っていても、記録が乗っ取られたり読めなくなったりしない(CodeQL js/http-to-file-access)。
 */
export const WHY = Object.freeze({
  timeout: '時間切れ',
  network: '通信できない',
  redirectToDefault: '既定画像へ転送',
  defaultImage: '既定画像(og-default.png)',
  http4xx: 'HTTP 4xx',
  http5xx: 'HTTP 5xx',
  httpOther: 'HTTP 200 以外',
  notImage: '画像でない応答',
  noMapHeader: 'x-og-map が 1 でない(地図を描けていない)',
  unreadableImage: '画像を読めない',
  navyText: '紺の文字カード',
  night: '夜景・既定画像',
  noOgImage: 'og:image が無い',
});

/** 状態番号を決まった文にする。 */
export function httpWhy(status) {
  if (status >= 500) return WHY.http5xx;
  if (status >= 400) return WHY.http4xx;
  return WHY.httpOther;
}
const BOT_UA = 'Twitterbot/1.0';

export function judge(key, value) {
  const b = OGP_BUDGET[key];
  if (value == null || !Number.isFinite(value)) return 'na';
  if (value <= b.good) return 'good';
  return value > b.bad ? 'bad' : 'warn';
}

export function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? v[Math.ceil(v.length / 2) - 1] : null;
}

/** 各回の値の中央値。1回でも測れなかった回があれば未測定(null)。 */
export function medianOfRuns(values) {
  return values.length > 0 && values.every((x) => Number.isFinite(x)) ? median(values) : null;
}

/**
 * 画素の割合から、地図カードか禁止の形かを決める。
 * 実測(2026-12-14 本番): 地図 bright≈0.47 dark≈0.004 / 紺の文字カード navy≈0.92 / 夜景・既定画像 dark≈0.87。
 * @param {{ bright: number, navy: number, dark: number }} f
 * @returns {'map' | 'navy-text' | 'night'}
 */
export function classifyPixels(f) {
  if (f.navy >= 0.5) return 'navy-text';
  if (f.dark >= 0.6) return 'night';
  return 'map';
}

/** 画像の割合(bright: 明るい / navy: #00427B 付近 / dark: 暗い)。sharp は使うときだけ読む。 */
export async function pixelFractions(buffer) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(buffer).removeAlpha().resize(300, 158, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let bright = 0;
  let navy = 0;
  let dark = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (y > 180) bright += 1;
    if (y < 60) dark += 1;
    if (r < 30 && Math.abs(g - 0x42) < 30 && Math.abs(b - 0x7b) < 35) navy += 1;
  }
  const n = info.width * info.height;
  return { bright: bright / n, navy: navy / n, dark: dark / n };
}

async function timedFetch(url, headers = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = Buffer.from(await res.arrayBuffer());
    return { res, body, ms: Date.now() - started };
  } catch (e) {
    return { error: e?.name === 'TimeoutError' ? WHY.timeout : WHY.network, ms: Date.now() - started };
  }
}

/** 画像1枚を見て、症状(null=正解)を返す。 */
export async function inspectImage(url, { requireMapHeader = false } = {}) {
  if (/\/og-default\.png(\?|$)/.test(url)) return { symptom: 'wrong', why: WHY.defaultImage, ms: 0 };
  const r = await timedFetch(url, { 'User-Agent': BOT_UA });
  if (r.error) return { symptom: 'noResult', why: r.error, ms: r.ms };
  const location = r.res.headers.get('location') || '';
  if (r.res.status >= 300 && r.res.status < 400) {
    if (/og-default\.png/.test(location)) return { symptom: 'wrong', why: WHY.redirectToDefault, ms: r.ms };
    return inspectImage(new URL(location, url).toString(), { requireMapHeader });
  }
  const type = r.res.headers.get('content-type') || '';
  if (r.res.status !== 200) return { symptom: 'noResult', why: httpWhy(r.res.status), ms: r.ms };
  if (!type.startsWith('image/')) return { symptom: 'noResult', why: WHY.notImage, ms: r.ms };
  if (requireMapHeader && r.res.headers.get('x-og-map') !== '1') return { symptom: 'wrong', why: WHY.noMapHeader, ms: r.ms };
  let kind;
  try { kind = classifyPixels(await pixelFractions(r.body)); } catch { return { symptom: 'noResult', why: WHY.unreadableImage, ms: r.ms }; }
  if (kind !== 'map') return { symptom: 'wrong', why: kind === 'navy-text' ? WHY.navyText : WHY.night, ms: r.ms };
  return { symptom: null, ms: r.ms };
}

export function ogImageOf(html) {
  const m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)
    || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
  return m ? m[1].replace(/&amp;/g, '&') : null;
}

export function renderUrl(base, c, mark) {
  const q = new URLSearchParams({ lat: String(c.lat), lng: String(c.lng), area: c.area, pref: c.pref, _m: mark });
  return `${base}/api/og?${q}`;
}

/** 1回分。数えた症状と、各件の結果。 */
async function measureOnce(base, mark) {
  const rows = [];
  for (const c of OGP_CASES.render) {
    const r = await inspectImage(renderUrl(base, c, mark), { requireMapHeader: true });
    rows.push({ kind: 'render', name: c.name, ...r });
  }
  for (const path of OGP_CASES.page) {
    const p = await timedFetch(`${base}${path}`, { 'User-Agent': BOT_UA });
    if (p.error || p.res.status !== 200) { rows.push({ kind: 'page', name: path, symptom: 'unopenable', why: p.error || httpWhy(p.res.status), ms: p.ms }); continue; }
    const img = ogImageOf(p.body.toString('utf8'));
    if (!img) { rows.push({ kind: 'page', name: path, symptom: 'unopenable', why: WHY.noOgImage, ms: p.ms }); continue; }
    const r = await inspectImage(img);
    rows.push({ kind: 'page', name: path, ...r, ms: p.ms + r.ms });
  }
  const count = (s) => rows.filter((x) => x.symptom === s).length;
  return { wrongCards: count('wrong'), noResult: count('noResult'), unopenable: count('unopenable'), rows };
}

/** 本番の版。届かなければ null。比べるだけで、結果には書かない。 */
async function productionSha(base) {
  const r = await timedFetch(`${base}/version.json?t=${Date.now()}`);
  if (r.error || r.res.status !== 200) return null;
  try { return JSON.parse(r.body.toString('utf8')).commitSha || null; } catch { return null; }
}

export async function measureOgp({ base, sha, runs }) {
  // 測った版として書くのは、呼んだ側が渡した --sha だけ(本番の応答の文字列は書かない)。
  const result = { instrument: 'measure-ogp', base, measuredSha: sha || null, runs, measuredAt: new Date().toISOString(), summary: {}, unmeasuredReason: null, perRun: [] };
  const actual = await productionSha(base);
  if (!sha) result.unmeasuredReason = '測る版(--sha)が指定されていない';
  else if (!actual) result.unmeasuredReason = '本番の version.json に届かない';
  else if (actual !== sha) result.unmeasuredReason = `本番の版が測りたい版(${sha.slice(0, 7)})と違う`;
  if (!result.unmeasuredReason) {
    for (let i = 0; i < runs; i += 1) result.perRun.push(await measureOnce(base, `${sha.slice(0, 7)}-${Date.now()}-${i}`));
  }
  for (const key of Object.keys(OGP_BUDGET)) {
    const each = result.perRun.map((r) => r[key]);
    result.summary[key] = { value: result.unmeasuredReason ? null : medianOfRuns(each), runs: each };
  }
  // 時間は注意止まり(合否に使わない)。回ごとの値と、中央値・揺れ幅(最大−最小)を残す。
  const renderPerRun = result.perRun.map((r) => median(r.rows.filter((x) => x.kind === 'render' && !x.symptom).map((x) => x.ms)));
  result.times = { renderMs: timeSummary(renderPerRun) };
  const names = [...new Set(result.perRun.flatMap((r) => r.rows.map((x) => x.name)))];
  result.timesMs = Object.fromEntries(names.map((n) => [n, result.perRun.map((r) => r.rows.find((x) => x.name === n)?.ms ?? null)]));
  return result;
}

/** 回ごとの値 → 中央値と揺れ幅。1回でも測れない回があれば両方 null。 */
export function timeSummary(perRun) {
  const ok = perRun.length > 0 && perRun.every((x) => Number.isFinite(x));
  return { value: ok ? median(perRun) : null, spread: ok ? Math.max(...perRun) - Math.min(...perRun) : null, runs: perRun };
}

/**
 * 前の良い版との時間の差を言葉にする。差が両方の揺れ幅の大きいほう以下なら「揺れの内」で、原因を言わない。
 * @returns {'unmeasured'|'within-noise'|'slower'|'faster'}
 */
export function timeChange(now, prev) {
  if (!now || !prev || ![now.value, now.spread, prev.value, prev.spread].every((x) => Number.isFinite(x))) return 'unmeasured';
  const diff = now.value - prev.value;
  if (Math.abs(diff) <= Math.max(now.spread, prev.spread)) return 'within-noise';
  return diff > 0 ? 'slower' : 'faster';
}

const CHANGE_WORDS = { unmeasured: '比べられない(どちらかが未測定)', 'within-noise': '揺れの内(原因は言わない)', slower: '遅くなった(揺れ幅を超えた・注意)', faster: '速くなった(揺れ幅を超えた)' };

/** 結果の要約(Summary 用)。数字だけ書く。 */
export function summaryMarkdown(result, prev = null) {
  const lines = ['### X 共有カードの症状', ''];
  if (result.unmeasuredReason) lines.push(`**未測定**: ${result.unmeasuredReason}`, '');
  lines.push('| 症状 | 中央値 | 各回 |', '|---|---|---|');
  for (const [key, b] of Object.entries(OGP_BUDGET)) {
    const s = result.summary[key];
    lines.push(`| ${b.label} | ${s.value ?? '未測定'}${s.value == null ? '' : b.unit} | ${s.runs.join(' / ') || '-'} |`);
  }
  lines.push('', '注意止まり(赤にしない):', '', '| 時間 | 中央値 | 揺れ幅 | 各回 | 前の良い版との差 |', '|---|---|---|---|---|');
  for (const [key, t] of Object.entries(OGP_TIMES)) {
    const s = result.times?.[key] || { value: null, spread: null, runs: [] };
    const p = prev?.times?.[key];
    const diff = p ? `${CHANGE_WORDS[timeChange(s, p)]}(前 ${p.value ?? '未測定'}${t.unit} ±${p.spread ?? '-'})` : '前の良い版の記録なし';
    lines.push(`| ${t.label} | ${s.value ?? '未測定'}${s.value == null ? '' : t.unit} | ${s.spread ?? '-'}${s.spread == null ? '' : t.unit} | ${s.runs.join(' / ') || '-'} | ${diff} |`);
  }
  const bad = result.perRun.flatMap((r, i) => r.rows.filter((x) => x.symptom).map((x) => `- ${i + 1}回目 ${x.name}: ${x.why}`));
  if (bad.length) lines.push('', ...bad);
  return lines.join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opt = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
  const base = (opt('--base') || 'https://surechigai.kimito.link').replace(/\/$/, '');
  const out = opt('--out') || '.artifacts/ogp.json';
  const result = await measureOgp({ base, sha: opt('--sha'), runs: Number(opt('--runs') || 5) });
  let prev = null;
  try { if (opt('--prev')) prev = JSON.parse(readFileSync(opt('--prev'), 'utf8')); } catch { /* 前の記録が読めない=比べない */ }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  const md = summaryMarkdown(result, prev);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`, { flag: 'a' });
  const verdicts = Object.keys(OGP_BUDGET).map((k) => judge(k, result.summary[k].value));
  process.exit(verdicts.includes('na') ? 2 : verdicts.includes('bad') ? 1 : 0);
}
