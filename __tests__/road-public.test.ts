/**
 * 道の状況の公開ページ /road（2026-12-22）の契約を固定する。
 *
 * 守ること:
 *   1. roadReport.recent はゲストも読める（publicProcedure）。create はログイン必須のまま
 *   2. ゲストに返す形はログイン済みと同じ（報告者を返さない・座標は丸めない・isSelf は false）
 *   3. 1件ごとに通報の道がある（報告番号・正確な座標つきのメール）
 *   4. /road を開いたら road_view を数える。入口（ホーム・メニュー）から来た分は entry で分ける
 *   5. 入口はホーム（ゲスト・ログイン済み）とメニューにある
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pickRoadReportMarkers } from "@/modules/encounter/core/road-report";
import { normalizeFunnelEvent } from "@/modules/encounter/core/funnel";
import {
  ROAD_DEFAULT_CENTER,
  parseRoadCenterParams,
  roadReportMailto,
  roadViewEntry,
  sortRoadReportsNewest,
} from "@/lib/road-public";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("roadReport ルーターの公開範囲", () => {
  const api = read("modules/encounter/api/road-report.ts");
  it("recent は publicProcedure、create は protectedProcedure", () => {
    expect(api).toMatch(/recent:\s*publicProcedure/);
    expect(api).toMatch(/create:\s*protectedProcedure/);
  });
  it("ゲストでは ctx.user を直接読まない（ブロック一覧はログイン時だけ）", () => {
    const recent = api.slice(api.indexOf("recent: publicProcedure"));
    expect(recent).not.toMatch(/ctx\.user\.id/);
    expect(recent).toMatch(/ctx\.user\?\.id \?\? null/);
  });
});

describe("pickRoadReportMarkers（ゲスト）", () => {
  const NOW = Date.parse("2026-12-22T09:00:00Z");
  const rows = [
    { id: 1, userId: 10, kind: "jam", lat: 37.44671234, lng: 138.85131234, place: "長岡市", reportedAt: new Date(NOW) },
  ];
  it("viewerId=null でも座標は丸めず、isSelf は false、報告者は返さない", () => {
    const out = pickRoadReportMarkers(rows, { lat: 37.4467, lng: 138.8513 }, new Set(), null);
    expect(out).toHaveLength(1);
    expect(out[0].lat).toBe(37.44671234);
    expect(out[0].lng).toBe(138.85131234);
    expect(out[0].isSelf).toBe(false);
    expect(Object.keys(out[0])).not.toContain("userId");
  });
});

describe("lib/road-public", () => {
  it("?lat=&lng= は受け取った値のまま、壊れていれば null", () => {
    expect(parseRoadCenterParams({ lat: "37.4467123", lng: "138.8513123" })).toEqual({
      lat: 37.4467123,
      lng: 138.8513123,
    });
    expect(parseRoadCenterParams({ lat: "abc", lng: "1" })).toBeNull();
    expect(parseRoadCenterParams({ lat: "95", lng: "1" })).toBeNull();
    expect(parseRoadCenterParams({})).toBeNull();
    expect(ROAD_DEFAULT_CENTER.label).toBe("東京駅");
  });

  it("?from= は許可された入口だけ通す", () => {
    expect(roadViewEntry("home")).toBe("home");
    expect(roadViewEntry(["menu"])).toBe("menu");
    expect(roadViewEntry("evil")).toBeUndefined();
    expect(roadViewEntry(undefined)).toBeUndefined();
  });

  it("通報メールに報告番号・種類・正確な座標が入る", () => {
    const url = roadReportMailto("admin@example.com", {
      id: 42,
      kind: "closed",
      lat: 37.44671234,
      lng: 138.85131234,
      place: "長岡市",
      reportedAt: "2026-12-22T09:00:00.000Z",
      isSelf: false,
    });
    expect(url.startsWith("mailto:admin@example.com?subject=")).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get("subject")).toContain("42");
    const body = parsed.searchParams.get("body") ?? "";
    expect(body).toContain("報告番号: 42");
    expect(body).toContain("通行止め");
    expect(body).toContain("37.44671234, 138.85131234");
  });

  it("リストは新しい順", () => {
    const mk = (id: number, t: string) => ({
      id,
      kind: "jam" as const,
      lat: 0,
      lng: 0,
      place: null,
      reportedAt: t,
      isSelf: false,
    });
    const out = sortRoadReportsNewest([mk(1, "2026-12-22T08:00:00Z"), mk(2, "2026-12-22T09:00:00Z")]);
    expect(out.map((r) => r.id)).toEqual([2, 1]);
  });
});

describe("ファネル road_view", () => {
  it("road_view を入口つきで数えられる", () => {
    expect(normalizeFunnelEvent({ step: "road_view" })).toEqual({ step: "road_view", entry: "none" });
    expect(normalizeFunnelEvent({ step: "road_view", entry: "home" })).toEqual({ step: "road_view", entry: "home" });
    expect(normalizeFunnelEvent({ step: "road_view", entry: "menu" })).toEqual({ step: "road_view", entry: "menu" });
  });
  it("画面を開いたときに road_view を送る", () => {
    expect(read("components/road/road-public-screen.tsx")).toMatch(/trackFunnel\("road_view"/);
  });
});

describe("配線（ソースで固定）", () => {
  it("/road の画面がある", () => {
    expect(read("app/road.tsx")).toMatch(/RoadPublicScreen/);
  });
  it("ゲストには「投稿するにはログイン」（戻り先 /road）、通報の道がある", () => {
    const screen = read("components/road/road-public-screen.tsx");
    expect(screen).toContain("投稿するにはログイン");
    expect(screen).toMatch(/RETURN_TO = "\/road"/);
    expect(screen).toMatch(/roadReportMailto\(/);
    expect(screen).toContain("通報");
  });
  it("入口: メニュー・ゲストのホーム・ログイン済みのホーム", () => {
    expect(read("components/organisms/global-menu.tsx")).toMatch(/path: "\/road\?from=menu"/);
    expect(read("components/post/post-guest-screen.tsx")).toMatch(/<HomeRoadEntry \/>/);
    expect(read("components/post/post-screen-view.tsx")).toMatch(/<HomeRoadEntry \/>/);
    expect(read("components/road/home-road-entry.tsx")).toMatch(/\/road\?from=home/);
  });
});

describe("/road はゲストの軽いシェルで開く", () => {
  it("ゲストは Clerk を読まない（/u/ や各タブと同じ）", async () => {
    const { shouldUseGuestWebShell } = await import("@/lib/clerk-public-routes");
    expect(shouldUseGuestWebShell("/road")).toBe(true);
    expect(shouldUseGuestWebShell("/road?from=home")).toBe(true);
  });
  it("メニュー・ホームから行ける /events・/lost もゲストのシェルのまま（切り替わって / に戻らない）", async () => {
    const { shouldUseGuestWebShell } = await import("@/lib/clerk-public-routes");
    expect(shouldUseGuestWebShell("/events")).toBe(true);
    expect(shouldUseGuestWebShell("/lost")).toBe(true);
  });
});
