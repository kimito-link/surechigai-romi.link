/**
 * プレミアムの GPX / GeoJSON 書き出し（全期間）。
 * - 座標の無い行は落とす
 * - サーバー側でプレミアムを確かめる（クライアントの表示は飾り）
 * - Web 以外・プレミアムでない人には行を出さない（docs/ENTITLEMENTS.md: 効果は Web だけ）
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildTrailGpx,
  toExportableTrailPoints,
  trailExportFilename,
} from "@/modules/encounter/core/trail-export";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

describe("toExportableTrailPoints", () => {
  it("lat/lng が無い・数でない行を落とし、残りはそのまま渡す", () => {
    const pts = toExportableTrailPoints([
      { lat: 35.68, lng: 139.76, recordedAt: "2026-12-01T00:00:00Z", placeName: "東京駅" },
      { lat: null, lng: 139.7, recordedAt: "2026-12-02T00:00:00Z" },
      { lat: 35.0, lng: null, recordedAt: "2026-12-03T00:00:00Z" },
      { lat: Number.NaN, lng: 135.0, recordedAt: "2026-12-04T00:00:00Z" },
    ]);
    expect(pts).toHaveLength(1);
    expect(pts[0]).toMatchObject({ lat: 35.68, lng: 139.76, placeName: "東京駅" });
    expect(buildTrailGpx(pts)).toContain('<wpt lat="35.68" lon="139.76">');
  });
});

describe("trailExportFilename", () => {
  it("日本時間の日付で名前を付ける（UTC 15時以降は翌日）", () => {
    expect(trailExportFilename("gpx", new Date("2026-12-13T15:30:00Z"))).toBe("surechigai-trail-2026-12-14.gpx");
    expect(trailExportFilename("geojson", new Date("2026-12-13T01:00:00Z"))).toBe("surechigai-trail-2026-12-13.geojson");
  });
});

describe("書き出しの口と行", () => {
  it("サーバーはプレミアムを確かめてから全期間をページ分けで返す", () => {
    const src = read("server/routers/premium.ts");
    const i = src.indexOf("exportTrailPage:");
    expect(i).toBeGreaterThan(0);
    const body = src.slice(i);
    expect(body.indexOf("isUserPremium(")).toBeGreaterThan(0);
    expect(body.indexOf("isUserPremium(")).toBeLessThan(body.indexOf("getMyDataExportPage("));
    expect(body).toContain("nextCursor");
  });

  it("行は Web 以外では描かず、プレミアムでないときも描かない", () => {
    const src = read("components/mypage/trail-export-row.tsx");
    expect(src).toContain('if (Platform.OS !== "web") return null;');
    expect(src).toContain('if (!canUseFeature("export", isPremium)) return null;');
  });

  it("マイページに書き出し行が置かれている", () => {
    expect(read("components/mypage/mypage-screen-view.tsx")).toContain("<TrailExportRow />");
  });
});
