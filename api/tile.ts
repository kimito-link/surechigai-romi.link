/**
 * api/tile.ts — 地図タイルの中継（/api/tile?z=&x=&y=）。
 *
 * アプリ（iOS・Android・Web）の地図はこの API だけを読む。取得元は lib/map/tile-source.ts。
 * ★2026-12-09: 端末から tile.openstreetmap.org を直接読むと「Access blocked」になり、
 *   iOS 1.0.2 が「地図の画面が読み込めない」で却下された（審査は米国の iPad）。
 * ★CDN で長くまとめる（同じタイルは取得元に何度も取りに行かない。OSM の利用規約もキャッシュを求めている）。
 * ★OSM が「Access blocked」画像を 200 で返すことがあるので、x-blocked ヘッダがあれば失敗として扱う。
 */
import { parseTileCoords, tileSources } from "../lib/map/tile-source.js";

export const config = { runtime: "edge" };

const CACHE_OK = "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000";
const FETCH_TIMEOUT_MS = 4000;

export default async function handler(req: Request): Promise<Response> {
  const { searchParams } = new URL(req.url);
  const coords = parseTileCoords(searchParams.get("z"), searchParams.get("x"), searchParams.get("y"));
  if (!coords) return new Response("bad tile", { status: 400, headers: { "Cache-Control": "no-store" } });

  for (const source of tileSources(coords.z, coords.x, coords.y)) {
    try {
      const r = await fetch(source.url, {
        headers: source.headers,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!r.ok || r.headers.get("x-blocked")) continue;
      const type = r.headers.get("content-type") ?? "image/png";
      if (!type.startsWith("image/")) continue;
      return new Response(await r.arrayBuffer(), {
        status: 200,
        headers: {
          "Content-Type": type,
          "Cache-Control": CACHE_OK,
          "Access-Control-Allow-Origin": "*",
          "X-Tile-Source": source.name,
        },
      });
    } catch {
      // 次の取得元へ
    }
  }
  return new Response("tile unavailable", { status: 502, headers: { "Cache-Control": "public, s-maxage=60" } });
}
