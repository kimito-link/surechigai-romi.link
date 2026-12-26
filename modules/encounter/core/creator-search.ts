/**
 * さがす画面の「人をさがす」検索の純粋ロジック（2026-12-10 りんくさん「IDで検索できたり」）。
 *
 * ★検索できるもの: X の ID（@なしでも可）・表示名・市区町村／都道府県。
 * ★駅名・店名は対象外。場所メモは X にポストする方針で、他人には返していないため（2026-11-12）。
 */

/** 検索語の最大長。長い入力は DB に投げない */
export const CREATOR_SEARCH_MAX_QUERY = 40;
/** 1回に返す人数 */
export const CREATOR_SEARCH_LIMIT = 30;
/**
 * 検索語が DB だけで当たらなかった人について、1回の検索で新しく Clerk に @ID を聞く最大人数。
 * Clerk で入った人は @ID が users に無いため（2026-12-26）。引いた人は 30 分覚えるので、
 * 次の検索ではこの上限を超えた人も照らせる（listed-handle-cache.ts）。
 */
export const CREATOR_SEARCH_PROFILE_FALLBACK_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * 検索語が空のときに出す「最近の足あと」の範囲（日数）。前から順に試し、誰かいた範囲で止める。
 * ★空の画面は「機能が無い」と同じに見えるので、24時間に誰もいなければ広げる（2026-12-10 会議）。
 */
export const CREATOR_SEARCH_RECENT_WINDOWS_DAYS = [1, 7, 30] as const;
export function recentWindowMs(days: number): number {
  return days * DAY_MS;
}

/**
 * 入力を検索語にそろえる。前後の空白・先頭の @ / ＠ を落とし、全角英数を半角に、小文字にする。
 * 何も残らなければ null。
 */
export function normalizeCreatorSearchQuery(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const halfWidth = raw.replace(/[Ａ-Ｚａ-ｚ０-９＿]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  const q = halfWidth
    .trim()
    .replace(/^[@＠]+/, "")
    .trim()
    .toLowerCase()
    .slice(0, CREATOR_SEARCH_MAX_QUERY);
  return q.length > 0 ? q : null;
}

/** ILIKE パターン用に % _ \ を逃がす */
export function escapeLikePattern(q: string): string {
  return q.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** 正規化済みの検索語が、文字列の一部に当たるか（大文字小文字は無視） */
export function textMatchesQuery(text: string | null | undefined, q: string): boolean {
  if (!text) return false;
  return text.toLowerCase().includes(q);
}
