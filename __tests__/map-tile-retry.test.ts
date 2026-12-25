/**
 * 地図タイルが取れなかったら読み直す（2026-12-25 iPhone で、みんなの居場所の地図に四角い空白が残った）。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { nextTileRetryDelay, tileRetryUrl, TILE_RETRY_DELAYS_MS } from "../lib/map/tile-retry";

const ROOT = resolve(__dirname, "..");

describe("地図タイルの読み直し", () => {
  it("読み直しの URL は回数を付けて、失敗の応答やキャッシュに当たらないようにする", () => {
    const url = "https://surechigai.kimito.link/api/tile?z=15&x=1&y=2";
    expect(tileRetryUrl(url, 0)).toBe(url);
    expect(tileRetryUrl(url, 1)).toBe(`${url}&r=1`);
    expect(tileRetryUrl(url, 2)).not.toBe(tileRetryUrl(url, 1));
    expect(tileRetryUrl("/t", 1)).toBe("/t?r=1");
  });

  it("決まった回数だけ、だんだん間をあけて読み直し、そのあとは止める", () => {
    expect(nextTileRetryDelay(0)).toBeNull();
    const delays = TILE_RETRY_DELAYS_MS.map((_, i) => nextTileRetryDelay(i + 1));
    expect(delays.every((d) => typeof d === "number")).toBe(true);
    expect([...delays].sort((a, b) => a! - b!)).toEqual(delays);
    expect(nextTileRetryDelay(TILE_RETRY_DELAYS_MS.length + 1)).toBeNull();
  });

  it("みんなの居場所の地図と精密地図は、読み直しの付いたタイル部品を使う", () => {
    for (const f of ["components/nearby/nearby-presence-map.tsx", "components/organisms/precision-tile-map.tsx"]) {
      const src = readFileSync(join(ROOT, f), "utf8");
      expect(src, f).toMatch(/<MapTile/);
      expect(src, f).not.toMatch(/source=\{\{\s*uri:\s*t(ile)?\.url\s*\}\}/);
    }
  });

  it("/api/tile は失敗をキャッシュしない（読み直しが同じ失敗に当たらない）", () => {
    const src = readFileSync(join(ROOT, "api/tile.ts"), "utf8");
    expect(src).toMatch(/status: 502,\s*\n\s*headers: \{ "Cache-Control": "no-store"/);
  });
});
