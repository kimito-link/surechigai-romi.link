/**
 * 都道府県ごとの静的OGP（描画・Blob・DB が失敗したときの受け皿）と既定画像 og-default.png を作る。
 * 実行: pnpm exec tsx scripts/generate-prefecture-og.mts [--origin https://surechigai.kimito.link]
 *
 * ★絵は本番の /api/og が描くものをそのまま使う（CLAUDE.md ディレクティブ 0.7）。
 *   以前はここで「紺の背景に地名だけ」の文字カードを描いていた（禁止の形。2026-12-14 に差し替え）。
 *   座標が無い受け皿なので、/api/og の夜景（その県に灯をともして「〇〇 のどこか」）になる。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { PREFECTURES } from "../lib/ogp/sanitize-public-place.js";

const originArg = process.argv.indexOf("--origin");
const origin = originArg >= 0 ? process.argv[originArg + 1] : "https://surechigai.kimito.link";
const outDir = new URL("../public/og/prefectures/", import.meta.url);

async function fetchOg(query: string): Promise<Buffer> {
  const res = await fetch(`${origin}/api/og${query}`, {
    headers: { Accept: "image/png", "User-Agent": "surechigai-static-og/1.0" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) {
    throw new Error(`/api/og${query}: ${res.status}`);
  }
  const body = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(body).metadata();
  if (meta.width !== 1200 || meta.height !== 630) throw new Error(`size: ${meta.width}x${meta.height}`);
  return body;
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  // 受け取ったバイト列をそのまま書かず、画像として読み直して書き出す（CodeQL: 通信の中身をファイルへ）
  const def = await sharp(await fetchOg("")).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(new URL("../public/og-default.png", import.meta.url), def);
  console.log(`og-default.png ${def.byteLength}`);
  for (const pref of PREFECTURES) {
    const png = await fetchOg(`?pref=${encodeURIComponent(pref.name)}`);
    const jpeg = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    writeFileSync(new URL(`${pref.code}.jpg`, outDir), jpeg);
    console.log(`${pref.code} ${pref.name} ${jpeg.byteLength}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
