/**
 * /u/<slug> の og:image（凍結した地図カード）の URL 組み立て。2026-12-10。
 * 古いポストの画像が X で「画像なし」になっていた件の回帰テスト。
 */
import { describe, expect, it } from "vitest";
import {
  frozenOgCardExists,
  frozenOgCardPath,
  frozenOgCardUrl,
  isOwnOgMapUrl,
  ogUrlFromFrozenQuery,
} from "../lib/ogp/frozen-og-card";
import { buildOgRedirectImageTarget } from "../lib/ogp/share-meta";

const location = {
  area: "茅野市",
  prefecture: "長野県",
  lat: 35.99788,
  lng: 138.14705,
  hasLocation: true,
  zoom: 14,
  recordedAt: new Date("2026-08-23T02:02:49Z"),
};

describe("frozen og card", () => {
  const ogUrl = buildOgRedirectImageTarget({
    origin: "https://surechigai.kimito.link",
    location,
    username: null,
    version: location.recordedAt.getTime(),
  });

  it("og:image は自分のドメインの /api/u/<slug>?img=1 で、/api/og の地図に戻せる", () => {
    const url = frozenOgCardUrl("TGszTcz7stEb", ogUrl);
    expect(url.startsWith("https://surechigai.kimito.link/api/u/TGszTcz7stEb?img=1&og=")).toBe(true);
    const og = new URL(url).searchParams.get("og") ?? undefined;
    // 地図は /api/og のまま（カードの見た目は変えない。CLAUDE.md ディレクティブ 0.7）
    expect(ogUrlFromFrozenQuery(og)).toBe(ogUrl);
  });

  it("同じ地図は同じ置き場所、場所や時刻が違えば別", () => {
    expect(frozenOgCardPath(ogUrl)).toBe(frozenOgCardPath(ogUrl));
    const other = buildOgRedirectImageTarget({
      origin: "https://surechigai.kimito.link",
      location: { ...location, lat: 36.036083 },
      username: null,
      version: location.recordedAt.getTime(),
    });
    expect(frozenOgCardPath(other)).not.toBe(frozenOgCardPath(ogUrl));
    expect(frozenOgCardPath(ogUrl)).toMatch(/^og-cards\/[0-9a-f]{40}\.jpg$/);
  });

  it("よそのURLや座標の無いクエリは受け付けない", () => {
    expect(isOwnOgMapUrl("https://evil.example/api/og?lat=1&lng=1")).toBe(false);
    expect(ogUrlFromFrozenQuery("area=x")).toBeNull();
    expect(ogUrlFromFrozenQuery(undefined)).toBeNull();
    expect(ogUrlFromFrozenQuery("lat=1&lng=2&v=3")).toBe(
      "https://surechigai.kimito.link/api/og?lat=1&lng=2&v=3",
    );
  });

  it("Blob が使えない環境では「凍結なし」とみなす（先回り描画は描くだけで落ちない）", async () => {
    const saved = { token: process.env.BLOB_READ_WRITE_TOKEN, store: process.env.BLOB_STORE_ID };
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_STORE_ID;
    try {
      await expect(frozenOgCardExists(frozenOgCardPath(ogUrl))).resolves.toBe(false);
    } finally {
      if (saved.token !== undefined) process.env.BLOB_READ_WRITE_TOKEN = saved.token;
      if (saved.store !== undefined) process.env.BLOB_STORE_ID = saved.store;
    }
  });
});
