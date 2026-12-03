import { describe, expect, it } from "vitest";
import {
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
