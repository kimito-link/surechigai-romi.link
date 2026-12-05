#!/usr/bin/env node
/**
 * lib/live-camera/river-cameras.json（約5.3MB・一回きりの取得結果）から、
 * API だけが読む軽量版 lib/live-camera/river-cameras-data.ts を作る。
 *
 * ★river.go.jp には一切アクセスしない（手元の JSON を変換するだけ）。
 * ★国か自治体かの判定は lib/live-camera/river-camera.ts の isNationalOwner（テスト付き）を使う。
 *   TypeScript を読むので tsx で動かす:
 *     npx tsx scripts/build-river-cameras-lite.mjs          # 書き出す
 *     npx tsx scripts/build-river-cameras-lite.mjs --verify # 書き出し済みと一致するか確かめる（差があれば exit 1）
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isNationalOwner, encodeRiverCameraRow } from "../lib/live-camera/river-camera.ts";

const SRC = resolve("lib/live-camera/river-cameras.json");
const OUT = resolve("lib/live-camera/river-cameras-data.ts");
const verify = process.argv.includes("--verify");

const src = JSON.parse(await readFile(SRC, "utf8"));
let national = 0;
const rows = src.cameras.map((c) => {
  const isNat = isNationalOwner(c.owner);
  if (isNat) national++;
  return encodeRiverCameraRow({
    id: c.id,
    name: c.name,
    lat: c.lat,
    lng: c.lng,
    kind: c.kind,
    national: isNat,
    river: c.river,
    municipality: c.municipality,
    prefecture: c.prefecture,
    ownCd: c.ownCd,
    sysCamId: c.sysCamId,
  });
});

const body = `/**
 * 自動生成（scripts/build-river-cameras-lite.mjs）。手で編集しない。
 * 元: lib/live-camera/river-cameras.json（${src.fetchedAt} 取得・${src.cameras.length} 台・うち国 ${national} 台）
 * 出典: 国土交通省 川の防災情報ホームページ（https://www.river.go.jp/）を加工して作成
 *
 * ★API（api/river-cameras.ts）だけが読む。画面側から import しない（約1MBあるため）。
 * 列は lib/live-camera/river-camera.ts の decodeRiverCameras を参照。
 */
export const RIVER_CAMERAS_FETCHED_AT = ${JSON.stringify(src.fetchedAt)};
export const RIVER_CAMERAS_COMPACT: string = ${JSON.stringify(rows.join("\n"))};
`;

if (verify) {
  const current = await readFile(OUT, "utf8").catch(() => "");
  if (current !== body) {
    console.error(`${OUT} が river-cameras.json と食い違っています。npx tsx scripts/build-river-cameras-lite.mjs で作り直してください。`);
    process.exit(1);
  }
  console.error(`OK: ${rows.length} 台（国 ${national}）`);
} else {
  await writeFile(OUT, body, "utf8");
  console.error(`${rows.length} 台（国 ${national}）→ ${OUT}（${(Buffer.byteLength(body) / 1024).toFixed(0)}KB）`);
}
