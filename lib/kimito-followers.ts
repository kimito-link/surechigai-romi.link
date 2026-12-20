/**
 * ★正本: kimito-link/kimitolink-linktree の shared/kimito-hub/kimito-followers.ts
 *   姉妹サービス側のこのファイルは自動同期で上書きされる。直接編集せず、正本を直すこと
 *   （本家 main にマージされると、各姉妹リポに同期 PR が自動で立つ）。
 *
 * kimito.link 共通アカウントに残っている「X のフォロワー数」を読む（純関数・依存なし）。
 *
 * ★なぜ要るか（2026-12-20 オーナー「他の関連アプリぜんぶだしたい」）:
 *   本家は毎日 JST 0:05 の cron（app/api/cron/followers-snapshot → lib/stats/followers-history.ts の
 *   snapshotFollowers）で、最近開いた人のフォロワー数を Clerk の
 *   publicMetadata.followersBaseline / followersBaselineDate（JST の日付 "YYYY-MM-DD"）に保存している。
 *   姉妹サービスは同じアカウントなので、この値を読めば X を読み直さずに出せる（X の読み取りは従量課金）。
 *   ★姉妹側で X の users/me などを新しく叩いてフォロワー数を取り直さない。出どころはここ1つ。
 *
 * ★出さない場合（null）:
 *   - 値が無い・数でない・負の数（未取得を 0 と見せない）。
 *   - 日付が無い・読めない・先の日付・MAX_AGE_DAYS より古い（何か月も前の数を今の数として見せない）。
 *
 * ★kimito-passport.js の readFollowers は同じ決まりの写し（kimito-followers.test.ts が食い違いを見張る）。
 */

/** これより古い値は出さない。cron は直近 14 日に開いた人を毎日更新するので、使っている人の値は 1〜2 日以内。 */
export const KIMITO_FOLLOWERS_MAX_AGE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type KimitoFollowers = {
  /** フォロワー数（0 以上の整数）。 */
  count: number;
  /** 数を読んだ日（JST、"YYYY-MM-DD"）。 */
  dateKey: string;
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Clerk の user.publicMetadata から、出してよいフォロワー数を取り出す。出せないときは null。
 * @param publicMetadata Clerk の user.publicMetadata
 * @param now いまの時刻（テスト用）
 */
export function readKimitoFollowers(
  publicMetadata: unknown,
  now: Date = new Date()
): KimitoFollowers | null {
  if (!isRecord(publicMetadata)) return null;
  const count = publicMetadata.followersBaseline;
  const dateKey = publicMetadata.followersBaselineDate;
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return null;
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const at = Date.parse(`${dateKey}T00:00:00+09:00`);
  if (!Number.isFinite(at)) return null;
  const age = now.getTime() - at;
  if (age < 0 || age > KIMITO_FOLLOWERS_MAX_AGE_DAYS * DAY_MS) return null;
  return { count: Math.floor(count), dateKey };
}

/** 画面に出す数字（"12,345"）。 */
export function formatKimitoFollowers(count: number): string {
  return Math.floor(count).toLocaleString("ja-JP");
}
