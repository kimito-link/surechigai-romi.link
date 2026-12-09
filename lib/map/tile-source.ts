/**
 * 地図タイルの取得元（サーバー側だけで使う）。
 *
 * ★2026-12-09: iOS 1.0.2(build 572) が「ポスト・さがす・軌跡が読み込めない」(2.1(a)) で却下された。
 *   アプリは tile.openstreetmap.org を端末から直接読んでいたが、OSM の公開タイルサーバーは
 *   利用規約に沿わないアプリからの取得に「Access blocked」の画像（x-blocked ヘッダ）を返す。
 *   → 端末は自分の API（/api/tile）だけを読み、取得元はここで1か所に決める。
 *     取得元を替えるときもアプリの出し直しが要らない（100年後も差し替えられる形）。
 *
 * 選び方（api/og.tsx の地図カードと同じ）:
 *   1. MAPTILER_KEY があれば MapTiler（キーはサーバーの中だけ）
 *   2. 無い・失敗したら OSM 標準タイル（身元の分かる User-Agent をつける）
 */
export const TILE_USER_AGENT =
  "surechigai-romi/1.0 (+https://surechigai.kimito.link; contact@surechigai-romi.link)";

export const MAX_TILE_ZOOM = 19;

export type TileSource = { name: "maptiler" | "osm"; url: string; headers: Record<string, string> };

export function tileSources(
  z: number,
  x: number,
  y: number,
  env: { MAPTILER_KEY?: string; MAPTILER_STYLE?: string } = {
    MAPTILER_KEY: process.env.MAPTILER_KEY,
    MAPTILER_STYLE: process.env.MAPTILER_STYLE,
  },
): TileSource[] {
  const sources: TileSource[] = [];
  if (env.MAPTILER_KEY) {
    const style = env.MAPTILER_STYLE || "streets-v2";
    sources.push({
      name: "maptiler",
      url: `https://api.maptiler.com/maps/${style}/256/${z}/${x}/${y}.png?key=${env.MAPTILER_KEY}`,
      headers: {},
    });
  }
  sources.push({
    name: "osm",
    url: `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    headers: { "User-Agent": TILE_USER_AGENT },
  });
  return sources;
}

/** z/x/y が地図タイルとして正しいか（整数・範囲内） */
export function parseTileCoords(
  zRaw: unknown,
  xRaw: unknown,
  yRaw: unknown,
): { z: number; x: number; y: number } | null {
  if ([zRaw, xRaw, yRaw].some((v) => typeof v !== "string" || !/^\d+$/.test(v))) return null;
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (![z, x, y].every(Number.isInteger)) return null;
  if (z < 0 || z > MAX_TILE_ZOOM) return null;
  const n = 2 ** z;
  if (x < 0 || x >= n || y < 0 || y >= n) return null;
  return { z, x, y };
}
