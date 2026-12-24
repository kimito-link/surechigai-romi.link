import { describe, expect, it } from "vitest";
import {
  checkinFunnelSteps,
  funnelStepForRevenueCatEvent,
  FUNNEL_ENTRIES,
  FUNNEL_STEPS,
  funnelDayJst,
  normalizeFunnelEvent,
} from "../modules/encounter/core/funnel";

describe("normalizeFunnelEvent", () => {
  it("許可された step はすべて通り、entry 省略は none になる", () => {
    for (const step of FUNNEL_STEPS) {
      expect(normalizeFunnelEvent({ step })).toEqual({ step, entry: "none" });
    }
  });

  it("許可された entry はすべて通る", () => {
    for (const entry of FUNNEL_ENTRIES) {
      expect(normalizeFunnelEvent({ step: "paywall_view", entry })).toEqual({ step: "paywall_view", entry });
    }
  });

  it("entry が null でも none になる", () => {
    expect(normalizeFunnelEvent({ step: "purchase", entry: null })).toEqual({ step: "purchase", entry: "none" });
  });

  it("未知の step は null", () => {
    expect(normalizeFunnelEvent({ step: "hack" })).toBeNull();
    expect(normalizeFunnelEvent({ step: "" })).toBeNull();
    expect(normalizeFunnelEvent({ step: "PURCHASE" })).toBeNull();
  });

  it("未知の entry は null", () => {
    expect(normalizeFunnelEvent({ step: "signup", entry: "banner" })).toBeNull();
    expect(normalizeFunnelEvent({ step: "signup", entry: "" })).toBeNull();
  });

  it("文字列以外は null", () => {
    expect(normalizeFunnelEvent({ step: 1 })).toBeNull();
    expect(normalizeFunnelEvent({ step: undefined })).toBeNull();
    expect(normalizeFunnelEvent({ step: ["signup"] })).toBeNull();
    expect(normalizeFunnelEvent({ step: "signup", entry: 3 })).toBeNull();
  });
});

describe("funnelDayJst", () => {
  it("UTC 15:00 以降は日本時間の翌日になる", () => {
    expect(funnelDayJst(new Date("2026-12-02T14:59:59Z"))).toBe("2026-12-02");
    expect(funnelDayJst(new Date("2026-12-02T15:00:00Z"))).toBe("2026-12-03");
  });
});

describe("funnelStepForRevenueCatEvent", () => {
  it("初回購入と解約だけ数える", () => {
    expect(funnelStepForRevenueCatEvent("INITIAL_PURCHASE")).toBe("purchase");
    expect(funnelStepForRevenueCatEvent("CANCELLATION")).toBe("cancel");
  });
  it("更新・復帰・返金・未知は数えない", () => {
    for (const t of ["RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE", "EXPIRATION", "REFUND", "TEST", ""]) {
      expect(funnelStepForRevenueCatEvent(t)).toBeNull();
    }
  });
});

describe("checkinFunnelSteps", () => {
  const base = { checkinsTotal: 5, checkinsToday: 2, activeDaysInFirstWeek: 2, withinFirstWeek: true };
  it("総数1で first_checkin", () => {
    expect(checkinFunnelSteps({ ...base, checkinsTotal: 1, checkinsToday: 1, activeDaysInFirstWeek: 1 })).toEqual([
      "first_checkin",
    ]);
  });
  it("2回目以降は first_checkin を数えない", () => {
    expect(checkinFunnelSteps({ ...base, checkinsTotal: 2 })).toEqual([]);
  });
  it("7日以内に3日目の1回目で activated_3in7", () => {
    expect(checkinFunnelSteps({ ...base, checkinsToday: 1, activeDaysInFirstWeek: 3 })).toEqual(["activated_3in7"]);
  });
  it("同じ日の2回目では数え直さない", () => {
    expect(checkinFunnelSteps({ ...base, checkinsToday: 2, activeDaysInFirstWeek: 3 })).toEqual([]);
  });
  it("4日目・7日を過ぎた後は数えない", () => {
    expect(checkinFunnelSteps({ ...base, checkinsToday: 1, activeDaysInFirstWeek: 4 })).toEqual([]);
    expect(checkinFunnelSteps({ ...base, checkinsToday: 1, activeDaysInFirstWeek: 3, withinFirstWeek: false })).toEqual(
      [],
    );
  });
});

describe("creator_search（ホームの推し検索）", () => {
  it("step creator_search と entry home が許可されている", () => {
    expect(normalizeFunnelEvent({ step: "creator_search", entry: "home" })).toEqual({
      step: "creator_search",
      entry: "home",
    });
  });

  it("ホームの入口は検索実行時に creator_search / home で数える", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(__dirname, "../components/post/oshi-search-entry.tsx"), "utf8");
    expect(src).toContain('trackFunnel("creator_search", "home")');
    expect(src.match(/trackFunnel\(/g)?.length).toBe(1);
  });
});
