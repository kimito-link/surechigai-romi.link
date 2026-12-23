/**
 * React Query / tRPC のキャッシュが「誰のデータか」を見て、別の人になったら捨てるかの判定（純関数）。
 *
 * ★2026-12-23: ログアウト・アカウント切り替えのあとも、前の人のキャッシュ（マイページ・図鑑・すれ違い等）が
 *   メモリと端末の保存（REACT_QUERY_OFFLINE_CACHE）に残り、次の人の画面に一瞬出うる状態だった。
 *   キャッシュの持ち主（Clerk の openId）を端末に覚えておき、ログイン状態が確定した時点で
 *   持ち主と今の人が違えば捨てる。Web など別の場所でログアウトしてアプリが未ログインで開いたときも同じ扱い。
 */
export const QUERY_CACHE_OWNER_KEY = "query_cache_owner";

export type QueryCacheOwnerDecision =
  /** まだ判定しない（ログイン状態の確認中・保存の復元中） */
  | { action: "wait" }
  /** そのまま（持ち主の記録だけ更新する） */
  | { action: "keep"; nextOwner: string | null }
  /** 前の人のキャッシュなので捨てる */
  | { action: "clear"; nextOwner: string | null };

export function decideQueryCacheReset({
  isReady,
  currentOwner,
  storedOwner,
}: {
  /** ログイン状態が確定し、保存済みキャッシュの復元も終わったか */
  isReady: boolean;
  /** いまの人（未ログインは null） */
  currentOwner: string | null;
  /** 端末に覚えていた持ち主。記録が無ければ null */
  storedOwner: string | null;
}): QueryCacheOwnerDecision {
  if (!isReady) return { action: "wait" };
  if (storedOwner === currentOwner) return { action: "keep", nextOwner: currentOwner };
  // 未ログイン → ログインは捨てない（未ログインのキャッシュは公開データだけ。AuthQuerySync が取り直す）。
  if (storedOwner === null) return { action: "keep", nextOwner: currentOwner };
  // 前の人 → 別の人 / 未ログイン
  return { action: "clear", nextOwner: currentOwner };
}
