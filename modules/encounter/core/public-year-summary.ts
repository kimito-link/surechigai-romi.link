/**
 * 公開ページ /u/<slug> に出す「〇〇年の足あと」の小さなまとめ（純関数）。
 *
 * 見せてよい行の判定（停止中・自宅マスク・足あとごとの公開設定）は ogp.getTrailBySlug と
 * 同じ規則で、呼び出し側（db/year-review-queries.ts）が DB で絞る。ここでは
 * 足あとごとの公開設定（本人以外には public だけ）と年の範囲をもう一度確かめてから数える。
 * 数字は丸めない（CLAUDE.md 設計原則1）。
 */
import { isLocationVisibleToOthers } from "./location-visibility.js";
import { buildYearReview, type YearReviewRow } from "./year-review.js";

export type PublicYearSummaryRow = YearReviewRow & { visibility: string | null };

export type PublicYearSummary = {
  year: number;
  /** この年の足あとの数 */
  total: number;
  prefectureCount: number;
  municipalityCount: number;
  /** その年の最初と最後の足あと（ISO 文字列）。0件なら null */
  firstAt: string | null;
  lastAt: string | null;
};

export function buildPublicYearSummary(
  year: number,
  rows: readonly PublicYearSummaryRow[],
  options: { isOwner: boolean },
): PublicYearSummary {
  const visible = options.isOwner ? rows : rows.filter((r) => isLocationVisibleToOthers(r.visibility));
  const review = buildYearReview(year, visible, new Set(), { newLimit: 0 });
  return {
    year,
    total: review.total,
    prefectureCount: review.prefectures.length,
    municipalityCount: review.municipalityCount,
    firstAt: review.firstAt,
    lastAt: review.lastAt,
  };
}

/** ISO 文字列 → 日本時間の「3月14日」。不正な値は null */
export function formatJstMonthDay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return `${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日`;
}
