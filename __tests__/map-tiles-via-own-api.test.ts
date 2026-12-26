/**
 * 地図タイルは端末から取得元（OSM 等）を直接読まず、自分の API（/api/tile）を通す。
 *
 * ★2026-12-09: iOS 1.0.2(build 572) が「ポスト・さがす・軌跡が読み込めない」(2.1(a)) で却下。
 *   tile.openstreetmap.org は規約に沿わないアプリからの取得に「Access blocked」画像（x-blocked）を返す。
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseTileCoords, tileSources } from "../lib/map/tile-source";

const ROOT = resolve(__dirname, "..");
/** ソースの文字列検索用（URL の検証ではない）。ホスト名を1つの文字列で書くと CodeQL が URL 検証と誤認する */
const OSM_TILE_HOST = ["tile", "openstreetmap", "org"].join(".");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe("地図タイルの読み方", () => {
  it("画面のコード（app/components/hooks/lib）は tile.openstreetmap.org を直接読まない", () => {
    const files = ["app", "components", "hooks", "lib"].flatMap((d) => walk(join(ROOT, d)));
    const tileSourceFile = join("lib", "map", "tile-source.ts");
    const offenders = files.filter(
      (f) => !f.endsWith(tileSourceFile) && readFileSync(f, "utf8").split(OSM_TILE_HOST).length > 1,
    );
    expect(offenders).toEqual([]);
  });

  it("精密地図のタイル URL は /api/tile", () => {
    const src = readFileSync(join(ROOT, "components/organisms/precision-tile-map.tsx"), "utf8");
    expect(src).toMatch(/url: tileUrl\(zoom, wrappedX, y\)/);
  });

  it("z/x/y は整数で範囲内だけ通す", () => {
    expect(parseTileCoords("15", "29105", "12903")).toEqual({ z: 15, x: 29105, y: 12903 });
    expect(parseTileCoords("2", "4", "0")).toBeNull();
    expect(parseTileCoords("20", "0", "0")).toBeNull();
    expect(parseTileCoords("1.5", "0", "0")).toBeNull();
    expect(parseTileCoords(null, "0", "0")).toBeNull();
  });

  it("MapTiler のキーがあれば先に使い、OSM には身元の分かる User-Agent をつける", () => {
    const withKey = tileSources(3, 1, 2, { MAPTILER_KEY: "k" });
    expect(withKey.map((s) => s.name)).toEqual(["maptiler", "osm"]);
    const noKey = tileSources(3, 1, 2, {});
    expect(noKey.map((s) => s.name)).toEqual(["osm"]);
    expect(noKey[0].headers["User-Agent"]).toMatch(/surechigai/);
  });
});
