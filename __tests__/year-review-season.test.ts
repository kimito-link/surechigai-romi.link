import { describe, expect, it } from "vitest";
import { isYearReviewSeason, yearReviewSeasonYear } from "../modules/encounter/core/year-review-season";

// 日本時間の日時を UTC の Date にする
const jst = (iso: string) => new Date(new Date(`${iso}Z`).getTime() - 9 * 60 * 60 * 1000);

describe("yearReviewSeasonYear（日本時間 12/1〜翌1/15）", () => {
  it("12月はその年", () => {
    expect(yearReviewSeasonYear(jst("2026-12-01T00:00:00"))).toBe(2026);
    expect(yearReviewSeasonYear(jst("2026-12-22T12:00:00"))).toBe(2026);
    expect(yearReviewSeasonYear(jst("2026-12-31T23:59:59"))).toBe(2026);
  });

  it("1月1日〜15日は前の年をふり返る", () => {
    expect(yearReviewSeasonYear(jst("2027-01-01T00:00:00"))).toBe(2026);
    expect(yearReviewSeasonYear(jst("2027-01-15T23:59:59"))).toBe(2026);
  });

  it("時期の外は null", () => {
    expect(yearReviewSeasonYear(jst("2026-11-30T23:59:59"))).toBeNull();
    expect(yearReviewSeasonYear(jst("2027-01-16T00:00:00"))).toBeNull();
    expect(yearReviewSeasonYear(jst("2026-07-01T12:00:00"))).toBeNull();
    expect(isYearReviewSeason(jst("2026-06-01T00:00:00"))).toBe(false);
  });

  it("UTC ではなく日本時間で区切る（UTC 11/30 15:00 = JST 12/1 0:00）", () => {
    expect(yearReviewSeasonYear(new Date("2026-11-30T15:00:00Z"))).toBe(2026);
    expect(yearReviewSeasonYear(new Date("2026-11-30T14:59:59Z"))).toBeNull();
    // UTC 1/15 15:00 = JST 1/16 0:00
    expect(yearReviewSeasonYear(new Date("2027-01-15T15:00:00Z"))).toBeNull();
    expect(isYearReviewSeason(new Date("2027-01-15T14:59:59Z"))).toBe(true);
  });
});
