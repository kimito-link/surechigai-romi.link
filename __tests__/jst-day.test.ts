/**
 * 「今日チェックインしたか」は JST の日付で揃える。
 * サーバーの地方時 0:00 や、直近24時間では、ポスト上部・ポスト下部・マイページが食い違う。
 */
import { describe, expect, it } from "vitest";
import { isRecordedOnJstToday, jstStartOfDayMs } from "../lib/jst-day";

describe("jstStartOfDayMs", () => {
  it("JST の 0:00 はその日の始まり", () => {
    const start = Date.parse("2026-04-02T00:00:00+09:00");
    expect(jstStartOfDayMs(start)).toBe(start);
    expect(jstStartOfDayMs(start + 30 * 60 * 1000)).toBe(start);
  });

  it("JST の 0:00 直前は前日の始まり", () => {
    const justBefore = Date.parse("2026-04-02T00:00:00+09:00") - 1;
    expect(jstStartOfDayMs(justBefore)).toBe(Date.parse("2026-04-01T00:00:00+09:00"));
  });
});

describe("isRecordedOnJstToday", () => {
  const now = new Date("2026-04-02T08:00:00+09:00");

  it("同じ JST の日の記録は今日", () => {
    expect(isRecordedOnJstToday("2026-04-02T00:10:00+09:00", now)).toBe(true);
  });

  it("前の JST の日でも 24 時間以内なら今日ではない", () => {
    expect(isRecordedOnJstToday("2026-04-01T20:00:00+09:00", now)).toBe(false);
  });

  it("記録が無ければ今日ではない", () => {
    expect(isRecordedOnJstToday(null, now)).toBe(false);
  });
});
