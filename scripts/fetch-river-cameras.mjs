#!/usr/bin/env node
/**
 * 国交省「川の防災情報」(https://www.river.go.jp/) の河川カメラ一覧を、
 * サイト自身が読んでいる JSON から取り出して lib/live-camera/river-cameras.json に書く。
 *
 * ★一回きりの下調べ用。定期実行（cron・CI・アプリ起動時）に組み込まないこと。
 *   川の防災情報「取り扱い上の注意」1.2) が、ツールによる定期的なデータ収集を控えるよう求め、
 *   定期・定常的に取るなら河川情報センターのデータ配信（有料）を使うよう案内している。
 *   詳細は docs/live-camera-map-research.md。
 *
 * 元データ（どちらもブラウザ版の app.js が読んでいるもの）:
 *   - 都道府県コード一覧 : https://www.river.go.jp/Config/setting.json の prefCd
 *   - 市区町村名         : https://www.river.go.jp/kawabou/file/files/obslist/idx/pref/twn/<prefCd>.json
 *   - カメラ一覧         : https://www.river.go.jp/kawabou/file/files/obslist/twninfo/obs/scam/<prefCd>.json
 *       prefTwn[].cctv[] = CCTV カメラ, prefTwn[].scam[] = 簡易型河川監視カメラ
 *
 * 使い方: node scripts/fetch-river-cameras.mjs [--out <path>] [--delay-ms 1500]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const ORIGIN = 'https://www.river.go.jp';
const FILES = `${ORIGIN}/kawabou/file/files`;
// 名乗る UA を付ける（curl/wget 既定の UA はサーバ側で 403 になる。ブラウザを装う必要はない）
const USER_AGENT = 'surechigai-romi-live-camera-research/0.1 (one-off; +https://surechigai-romi.link)';

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const OUT = resolve(argValue('--out', 'lib/live-camera/river-cameras.json'));
const DELAY_MS = Number(argValue('--delay-ms', '1500'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/** setting.json の中から prefCd を全部拾う（構造に依存せず再帰で探す） */
function collectPrefCodes(node, out = new Set()) {
  if (Array.isArray(node)) node.forEach((n) => collectPrefCodes(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'prefCd' && Number.isFinite(Number(v))) out.add(Number(v));
      else collectPrefCodes(v, out);
    }
  }
  return out;
}

/**
 * カメラは1台1行で書く（字下げつきの整形だと 5MB を超え、リポの「5MB超の追跡ファイル」検査に掛かるため）。
 * 差分は「どのカメラの行が変わったか」で読める。
 */
function formatOutput(out) {
  const { cameras, ...head } = out;
  const headJson = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  const rows = cameras.map((c) => `    ${JSON.stringify(c)}`).join(',\n');
  return `${headJson},\n  "cameras": [\n${rows}\n  ]\n}\n`;
}

const KIND = { cctv: 'cctv', scam: 'simple' }; // simple = 簡易型河川監視カメラ

async function main() {
  const setting = await getJson(`${ORIGIN}/Config/setting.json`);
  const prefCodes = [...collectPrefCodes(setting)].sort((a, b) => a - b);
  console.error(`prefCd ${prefCodes.length} 件: ${prefCodes.join(',')}`);

  const byId = new Map();
  const perPref = [];
  for (const prefCd of prefCodes) {
    const idx = await getJson(`${FILES}/obslist/idx/pref/twn/${prefCd}.json`);
    await sleep(DELAY_MS);
    const cams = await getJson(`${FILES}/obslist/twninfo/obs/scam/${prefCd}.json`);
    await sleep(DELAY_MS);
    if (!idx || !cams) {
      console.error(`prefCd ${prefCd}: 404 のため飛ばす`);
      continue;
    }
    const twnName = new Map((idx.twnInfo ?? []).map((t) => [t.twnCd, t.twnNm]));
    let n = 0;
    for (const twn of cams.prefTwn ?? []) {
      if (!twn) continue;
      for (const key of ['cctv', 'scam']) {
        for (const c of twn[key] ?? []) {
          if (c?.scamId == null || c.lat == null || c.lon == null) continue;
          const id = String(c.scamId);
          if (byId.has(id)) continue;
          byId.set(id, {
            id,
            name: c.name,
            lat: c.lat,
            lng: c.lon,
            // 北海道は「北海道道北」等の4地域に分かれて来るので都道府県名に揃える
            prefecture: idx.prefNm.startsWith('北海道') ? '北海道' : idx.prefNm,
            municipality: twnName.get(twn.twnCd) ?? null,
            imageUrl: c.currProvUrl ?? c.currentUrl ?? null,
            normalImageUrl: c.normProvUrl ?? c.normallyUrl ?? null,
            kind: KIND[key],
            owner: c.ownName ?? null,
            river: c.rvrNm ?? null,
            // 観測所ページの URL はこの2つと kind・id から組み立てる（lib/live-camera/river-camera.ts の buildRiverSourcePage）。
            // URL そのものを入れると一覧が 5MB を超えるので入れない。
            ownCd: String(c.ownCd),
            sysCamId: String(c.sysCamId),
          });
          n++;
        }
      }
    }
    perPref.push({ prefCd, prefecture: idx.prefNm, count: n });
    console.error(`prefCd ${prefCd} ${idx.prefNm}: ${n}`);
  }

  const cameras = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  const out = {
    source: '国土交通省 川の防災情報 (https://www.river.go.jp/)',
    fetchedAt: new Date().toISOString(),
    note: '一回きりの下調べで取得。定期取得は不可（docs/live-camera-map-research.md）。',
    count: cameras.length,
    perPrefecture: perPref,
    cameras,
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, formatOutput(out), 'utf8');
  console.error(`合計 ${cameras.length} 件 → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
