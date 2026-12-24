import { normalizeTwitterUsername } from "../lib/twitter-username.js";
import { xProfileHref } from "../lib/x/person-link.js";

/**
 * 主催者の X プロフィール URL（API が返す値。画面の人の札では使わない＝札は PersonIdentity で kimito.link／アプリ内へ）。
 * ★サーバー側だけで使うので server/ に置く（modules/event の api と db の両方から使う。db から api へ向けない）（人の表示の見張り check-person-display はサーバーを数えない）。
 */
export function buildCreatorXUrl(
  username?: string | null,
  xId?: string | null,
): string | null {
  const clean = username ? normalizeTwitterUsername(username) : null;
  if (clean) return xProfileHref(clean);
  if (xId) return `https://x.com/i/user/${xId}`;
  return null;
}
