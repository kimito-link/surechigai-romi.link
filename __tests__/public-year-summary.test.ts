import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPublicYearSummary, formatJstMonthDay } from "../modules/encounter/core/public-year-summary";
import { normalizeFunnelEvent } from "../modules/encounter/core/funnel";

const getDbMock = vi.fn();
const getPublicYearSummaryBySlugMock = vi.fn();
vi.mock("../server/db/connection.js", () => ({ getDb: () => getDbMock() }));
vi.mock("../modules/encounter/db/year-review-queries.js", () => ({
  getYearReview: vi.fn(),
  getPublicYearSummaryBySlug: (...args: unknown[]) => getPublicYearSummaryBySlugMock(...args),
}));

const rows = [
  { recordedAt: "2026-03-14T03:00:00Z", prefecture: "東京都", municipality: "渋谷区", visibility: "public" },
  { recordedAt: "2026-05-01T03:00:00Z", prefecture: "東京都", municipality: "新宿区", visibility: null },
  { recordedAt: "2026-08-10T03:00:00Z", prefecture: "大阪府", municipality: "大阪市北区", visibility: "private" },
  // JST では 2027-01-01 なので 2026 年には入らない
  { recordedAt: "2026-12-31T15:30:00Z", prefecture: "京都府", municipality: "京都市", visibility: "public" },
  { recordedAt: "2025-12-31T14:59:00Z", prefecture: "京都府", municipality: "京都市", visibility: "public" },
];

describe("buildPublicYearSummary", () => {
  it("他人が見るときは非公開の足あとを数えない・年の範囲は日本時間", () => {
    expect(buildPublicYearSummary(2026, rows, { isOwner: false })).toEqual({
      year: 2026,
      total: 2,
      prefectureCount: 1,
      municipalityCount: 2,
      firstAt: "2026-03-14T03:00:00.000Z",
      lastAt: "2026-05-01T03:00:00.000Z",
    });
  });

  it("本人が見るときは非公開も数える", () => {
    const s = buildPublicYearSummary(2026, rows, { isOwner: true });
    expect(s.total).toBe(3);
    expect(s.prefectureCount).toBe(2);
    expect(s.lastAt).toBe("2026-08-10T03:00:00.000Z");
  });

  it("0件なら日付は null", () => {
    expect(buildPublicYearSummary(2026, [], { isOwner: false })).toMatchObject({ total: 0, firstAt: null, lastAt: null });
  });
});

describe("formatJstMonthDay", () => {
  it("日本時間の月日にする", () => {
    expect(formatJstMonthDay("2026-12-31T15:30:00Z")).toBe("1月1日");
    expect(formatJstMonthDay("2026-03-14T03:00:00Z")).toBe("3月14日");
    expect(formatJstMonthDay(null)).toBeNull();
    expect(formatJstMonthDay("nope")).toBeNull();
  });
});

describe("年末入口のファネル entry", () => {
  it("入口ごとに別の entry として受け付ける", () => {
    for (const entry of ["season_checkin", "season_mypage", "season_menu", "public_year"]) {
      expect(normalizeFunnelEvent({ step: "review_view", entry })).toEqual({ step: "review_view", entry });
    }
  });
});

describe("zukan.publicYearSummary", () => {
  beforeEach(() => {
    getDbMock.mockReset();
    getPublicYearSummaryBySlugMock.mockReset();
  });

  async function caller(user: { id: number } | null) {
    const { zukanRouter } = await import("../modules/encounter/api/zukan");
    return zukanRouter.createCaller({
      req: { headers: {} } as never,
      res: { setHeader: () => {} } as never,
      user: user as never,
    });
  }

  it("ログインなしでも呼べ、閲覧者なし(null)として公開規則の集計に渡す", async () => {
    getDbMock.mockResolvedValue({});
    const summary = { year: 2026, total: 3, prefectureCount: 1, municipalityCount: 2, firstAt: null, lastAt: null };
    getPublicYearSummaryBySlugMock.mockResolvedValue(summary);
    const res = await (await caller(null)).publicYearSummary({ slug: "abc123", year: 2026 });
    expect(res).toEqual({ summary });
    expect(getPublicYearSummaryBySlugMock).toHaveBeenCalledWith({}, "abc123", 2026, null);
  });

  it("ログイン中は閲覧者 id を渡す（本人なら非公開も数えるため）", async () => {
    getDbMock.mockResolvedValue({});
    getPublicYearSummaryBySlugMock.mockResolvedValue(null);
    const res = await (await caller({ id: 42 })).publicYearSummary({ slug: "abc123", year: 2026 });
    expect(res).toEqual({ summary: null });
    expect(getPublicYearSummaryBySlugMock).toHaveBeenCalledWith({}, "abc123", 2026, 42);
  });

  it("DB 未接続なら summary: null（throw しない）", async () => {
    getDbMock.mockResolvedValue(null);
    const res = await (await caller(null)).publicYearSummary({ slug: "abc123" });
    expect(res).toEqual({ summary: null });
    expect(getPublicYearSummaryBySlugMock).not.toHaveBeenCalled();
  });

  it("slug の形が不正なら弾く", async () => {
    await expect((await caller(null)).publicYearSummary({ slug: "../etc" })).rejects.toThrow();
  });
});
