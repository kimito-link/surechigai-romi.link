import { describe, it, expect } from "vitest";
import {
  buildYearReview,
  buildYearReviewShareText,
  jstYear,
  jstYearRange,
  municipalityKey,
} from "../modules/encounter/core/year-review";

const row = (iso: string, prefecture: string | null, municipality: string | null) => ({
  recordedAt: iso,
  prefecture,
  municipality,
});

describe("jstYear / jstYearRange", () => {
  it("日本時間で年をまたぐ", () => {
    // 2026-12-31T15:00Z = 2027-01-01 00:00 JST
    expect(jstYear(new Date("2026-12-31T14:59:59Z"))).toBe(2026);
    expect(jstYear(new Date("2026-12-31T15:00:00Z"))).toBe(2027);
    const { start, end } = jstYearRange(2026);
    expect(start.toISOString()).toBe("2025-12-31T15:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T15:00:00.000Z");
  });
});

describe("buildYearReview", () => {
  const rows = [
    row("2026-01-05T01:00:00Z", "東京都", "新宿区"),
    row("2026-01-05T03:00:00Z", "東京都", "新宿区"),
    row("2026-03-10T01:00:00Z", "京都府", "京都市"),
    row("2026-03-11T01:00:00Z", "東京都", "渋谷区"),
    row("2026-12-31T14:00:00Z", "大阪府", "大阪市"), // 12/31 23:00 JST
    row("2026-12-31T15:30:00Z", "北海道", "札幌市"), // 2027 JST → 除外
    row("2025-06-01T00:00:00Z", "東京都", "新宿区"), // 前年 → 除外
    row("bad-date", "東京都", "港区"),
  ];
  const prior = new Set([municipalityKey("東京都", "新宿区")]);
  const r = buildYearReview(2026, rows, prior);

  it("その年の件数・日数・月別を日本時間で数える", () => {
    expect(r.total).toBe(5);
    expect(r.activeDays).toBe(4);
    expect(r.months[0]).toBe(2);
    expect(r.months[2]).toBe(2);
    expect(r.months[11]).toBe(1);
    expect(r.months.reduce((a, b) => a + b, 0)).toBe(5);
  });

  it("都道府県は多い順", () => {
    expect(r.prefectures[0]).toEqual({ name: "東京都", count: 3 });
    expect(r.prefectures.map((p) => p.name)).toHaveLength(3);
  });

  it("前年に行った市区町村は「初めて」に入れない", () => {
    expect(r.municipalityCount).toBe(4);
    expect(r.newMunicipalityCount).toBe(3);
    expect(r.newMunicipalities.map((m) => m.municipality)).toEqual(["京都市", "渋谷区", "大阪市"]);
  });

  it("最初と最後", () => {
    expect(r.firstAt).toBe("2026-01-05T01:00:00.000Z");
    expect(r.lastAt).toBe("2026-12-31T14:00:00.000Z");
  });

  it("0件でも壊れない", () => {
    const empty = buildYearReview(2026, [], new Set());
    expect(empty.total).toBe(0);
    expect(empty.firstAt).toBeNull();
    expect(empty.months).toHaveLength(12);
    expect(buildYearReviewShareText(empty)).toContain("2026年");
  });

  it("シェア文に数字が入る", () => {
    expect(buildYearReviewShareText(r)).toBe("2026年は3都道府県・4市区町村に、5回の足あとを残した。");
  });

  it("上限で切っても総数は残る", () => {
    const capped = buildYearReview(2026, rows, new Set(), { newLimit: 1 });
    expect(capped.newMunicipalities).toHaveLength(1);
    expect(capped.newMunicipalityCount).toBe(4);
  });
});
