/**
 * さがす画面の打っている途中のアカウント候補（純関数）。
 * 有料の X Search は使わない。
 */

/** 1回に返す候補の上限 */
export const ACCOUNT_SUGGEST_LIMIT = 8;
/** 候補を取りに行く最短文字数（正規化後） */
export const ACCOUNT_SUGGEST_MIN_QUERY = 2;

export type AccountSuggestCandidate = {
  id: string;
  name: string;
  username: string;
  profileImage: string;
  followersCount?: number;
  /** 足あとページへ行けるとき（このアプリで参加している人） */
  shareSlug?: string | null;
  kimitoProfileUrl?: string | null;
  /** cache = 以前覚えた @ID、kimito = Clerk 登録者 */
  source: "cache" | "kimito";
};

export function mergeSuggestCandidates(
  lists: AccountSuggestCandidate[][],
  limit = ACCOUNT_SUGGEST_LIMIT,
): AccountSuggestCandidate[] {
  const seen = new Set<string>();
  const out: AccountSuggestCandidate[] = [];
  for (const list of lists) {
    for (const c of list) {
      const key = c.username.toLowerCase();
      if (!key) continue;
      if (seen.has(key)) {
        // 先に入った候補（覚えている @ID）にフォロワー数や写真が無いとき、
        // 同じ人のあとの候補（kimito.link 登録者）が無料で持っていれば、それで補う。数字は作らない。
        const kept = out.find((o) => o.username.toLowerCase() === key);
        if (kept) {
          if (kept.followersCount == null && typeof c.followersCount === "number") {
            kept.followersCount = c.followersCount;
          }
          if (!kept.profileImage && c.profileImage) kept.profileImage = c.profileImage;
        }
        continue;
      }
      // 上限に達したあとも、すでに出した人と同じ @ID の候補は読み飛ばさず、フォロワー数と写真の補いに使う
      if (out.length >= limit) continue;
      seen.add(key);
      out.push({ ...c });
    }
  }
  return out;
}
