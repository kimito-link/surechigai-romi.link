/**
 * 日本時間の日付の境目。
 * 「今日チェックインしたか」は端末やサーバーの地方時ではなく JST で揃える。
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const JST_OFFSET_MS = 9 * HOUR_MS;

/** 日本時間の今日 0:00（UTC ミリ秒） */
export function jstStartOfDayMs(nowMs: number): number {
  const jst = nowMs + JST_OFFSET_MS;
  return jst - (((jst % DAY_MS) + DAY_MS) % DAY_MS) - JST_OFFSET_MS;
}

/** 記録時刻が、いまの JST の今日に入るか */
export function isRecordedOnJstToday(
  recordedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (recordedAt == null) return false;
  const t = new Date(recordedAt).getTime();
  if (!Number.isFinite(t)) return false;
  return t >= jstStartOfDayMs(now.getTime());
}
