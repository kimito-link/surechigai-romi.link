import { describe, expect, it } from "vitest";
import { fitJapanRadarMapSize } from "../lib/japan-radar-fit";

describe("fitJapanRadarMapSize", () => {
  it("枠の短辺に収め、画面の短辺を 2.2 倍しない", () => {
    expect(fitJapanRadarMapSize(360, 280)).toBe(280);
    expect(fitJapanRadarMapSize(360, 280)).toBeLessThan(360 * 2.2);
  });

  it("枠が測れていなければ 0", () => {
    expect(fitJapanRadarMapSize(0, 280)).toBe(0);
    expect(fitJapanRadarMapSize(360, 0)).toBe(0);
  });
});
