/**
 * 年末の「〇〇年の足あと」入口を出す時期（純関数）。
 *
 * X に一年のまとめが流れるのは 12/28〜1/1 ごろ。その前後をとって、日本時間の
 * 12/1〜翌1/15 だけ入口（チェックイン完了・マイページ上部・メニュー）を出す。
 * 1月に入ったら、ふり返るのは「前の年」（1/5 に見せるのは 2026年の足あと）。
 * DB や外部依存を import しないこと。
 */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 時期の中なら、ふり返る年を返す。時期の外なら null。 */
export function yearReviewSeasonYear(now: Date = new Date()): number | null {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth() + 1;
  const day = jst.getUTCDate();
  if (month === 12) return year;
  if (month === 1 && day <= 15) return year - 1;
  return null;
}

export function isYearReviewSeason(now: Date = new Date()): boolean {
  return yearReviewSeasonYear(now) !== null;
}
