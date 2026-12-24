import { normalizeTwitterUsername } from "./twitter-username.js";
import { xProfileHref } from "./x/person-link.js";

/** 主催者の X プロフィール URL */
export function buildCreatorXUrl(
  username?: string | null,
  xId?: string | null,
): string | null {
  const clean = username ? normalizeTwitterUsername(username) : null;
  if (clean) return xProfileHref(clean);
  if (xId) return `https://x.com/i/user/${xId}`;
  return null;
}
