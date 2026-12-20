/**
 * 道の状況（雪道の渋滞・通行止めなど）をみんなでシェアする機能（2026-12-20）の契約を固定する。
 *
 * 守ること:
 *   1. X の下書きは本文だけ道の状況向け。ハッシュタグは #すれ違ひ渋滞（リンクはいつもの /s/<id> 地図カード）
 *   2. 地図に出すのは直近3時間だけ（古いほど薄く、3時間を過ぎたら 0）
 *   3. ブロック相手・50kmの外・不明な種類は地図に出さない。座標は丸めずそのまま返す
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ROAD_HASHTAG,
  ROAD_REPORT_KINDS,
  ROAD_REPORT_WINDOW_MS,
  boundingBox,
  buildRoadShareText,
  distanceKm,
  pickRoadReportMarkers,
  roadReportAgeLabel,
  roadReportOpacity,
  roadXSearchUrl,
} from "@/modules/encounter/core/road-report";

const NOW = Date.parse("2026-12-20T13:00:00Z");

describe("buildRoadShareText", () => {
  it("地名つきで種類ごとの本文と #すれ違ひ渋滞 を返す", () => {
    const r = buildRoadShareText("jam", "長岡市");
    expect(r.text.startsWith("長岡市で渋滞してるよ")).toBe(true);
    expect(r.hashtags[0]).toBe(ROAD_HASHTAG);
    expect(ROAD_HASHTAG).toBe("すれ違ひ渋滞");
    expect(r.hashtags).toContain("君斗りんくのすれ違ひ通信");
  });

  it("地名が無いときは「ここで」", () => {
    expect(buildRoadShareText("closed", null).text.startsWith("ここで通行止め")).toBe(true);
  });

  it("全種類に本文がある", () => {
    for (const k of ROAD_REPORT_KINDS) {
      expect(buildRoadShareText(k, "湯沢町").text.length).toBeGreaterThan(5);
    }
  });
});

describe("roadXSearchUrl", () => {
  it("ハッシュタグ＋地名を新しい順で探す", () => {
    const url = new URL(roadXSearchUrl("長岡市"));
    expect(url.hostname).toBe("x.com");
    expect(url.searchParams.get("q")).toBe("#すれ違ひ渋滞 長岡市");
    expect(url.searchParams.get("f")).toBe("live");
  });
});

describe("経過時間と薄さ", () => {
  it("〇分前・〇時間〇分前", () => {
    expect(roadReportAgeLabel(NOW - 20_000, NOW)).toBe("たったいま");
    expect(roadReportAgeLabel(NOW - 12 * 60_000, NOW)).toBe("12分前");
    expect(roadReportAgeLabel(NOW - 125 * 60_000, NOW)).toBe("2時間5分前");
    expect(roadReportAgeLabel(NOW - 60 * 60_000, NOW)).toBe("1時間前");
  });

  it("たったいまは 1、3時間で 0.4、3時間を過ぎたら 0", () => {
    expect(roadReportOpacity(NOW, NOW)).toBe(1);
    expect(roadReportOpacity(NOW - ROAD_REPORT_WINDOW_MS, NOW)).toBe(0.4);
    expect(roadReportOpacity(NOW - ROAD_REPORT_WINDOW_MS - 1, NOW)).toBe(0);
  });
});

describe("pickRoadReportMarkers", () => {
  const center = { lat: 37.4467, lng: 138.8513 }; // 長岡駅
  const base = { place: "長岡市", reportedAt: new Date(NOW - 10 * 60_000) };
  const rows = [
    { id: 1, userId: 10, kind: "jam", lat: 37.44671234, lng: 138.85131234, ...base },
    { id: 2, userId: 20, kind: "closed", lat: 37.5, lng: 138.9, ...base }, // ブロック相手
    { id: 3, userId: 30, kind: "jam", lat: 35.6812, lng: 139.7671, ...base }, // 東京駅（範囲外）
    { id: 4, userId: 40, kind: "bogus", lat: 37.45, lng: 138.85, ...base }, // 不明な種類
    { id: 5, userId: 99, kind: "icy", lat: 37.46, lng: 138.86, ...base }, // 自分
  ];

  it("ブロック相手・範囲外・不明な種類を落とし、座標は丸めない", () => {
    const out = pickRoadReportMarkers(rows, center, new Set([20]), 99);
    expect(out.map((r) => r.id)).toEqual([1, 5]);
    expect(out[0].lat).toBe(37.44671234);
    expect(out[0].lng).toBe(138.85131234);
    expect(out[0].isSelf).toBe(false);
    expect(out[1].isSelf).toBe(true);
    expect(out[0].reportedAt).toBe(new Date(NOW - 10 * 60_000).toISOString());
  });
});

describe("距離と四角", () => {
  it("長岡駅〜東京駅はおよそ 200km", () => {
    const d = distanceKm({ lat: 37.4467, lng: 138.8513 }, { lat: 35.6812, lng: 139.7671 });
    expect(d).toBeGreaterThan(190);
    expect(d).toBeLessThan(220);
  });

  it("四角は中心を含み、半径ぶん広がる", () => {
    const b = boundingBox({ lat: 37.4, lng: 138.8 }, 50);
    expect(b.minLat).toBeLessThan(37.4);
    expect(b.maxLat - b.minLat).toBeCloseTo(100 / 111.32, 3);
    expect(b.maxLng - b.minLng).toBeGreaterThan(b.maxLat - b.minLat);
  });
});

describe("配線（ソースで固定）", () => {
  const root = path.resolve(__dirname, "..");
  const read = (p: string) => readFileSync(path.join(root, p), "utf8");

  it("道の状況の共有は shareMyLocation(kind=road) を通る（＝いつもの /s/<id> 地図カード）", () => {
    const screen = read("components/checkin/checkin-authenticated-screen.tsx");
    expect(screen).toMatch(/handleShareLocation\("x", "road", roadKind\)/);
    const share = read("lib/share.ts");
    expect(share).toMatch(/options\?\.kind === "road"/);
  });

  it("サーバーはクライアントの座標を受け取らない（足あとの座標を写す）", () => {
    const api = read("modules/encounter/api/road-report.ts");
    const createInput = api.slice(api.indexOf("create:"), api.indexOf(".mutation("));
    expect(createInput).not.toMatch(/lat|lng/);
  });

  it("ルーターに登録されている", () => {
    expect(read("server/routers/index.ts")).toMatch(/roadReport: roadReportRouter/);
  });

  it("退会で road_reports も消す", () => {
    expect(read("modules/encounter/db/account-deletion.ts")).toMatch(/delete\(roadReports\)/);
  });
});
