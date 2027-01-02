/**
 * プロフィール画像 URL の優先順位（X / Clerk 実画像 > unavatar > なし）。
 * kimito.link OGP は一覧サムネに使わない。
 */

import { normalizeTwitterUsername } from "./twitter-username.js";

/** kimito.link が生成する OGP サムネ（X アイコンではないため一覧では除外） */
export function isKimitoGeneratedProfileImage(
  url: string | null | undefined,
): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.hostname.includes("kimito.link") &&
      u.pathname.includes("opengraph-image")
    );
  } catch {
    return false;
  }
}

/** X / Google / Clerk プロキシのアバターを高解像度（400px）に揃えてピンボケを防ぐ */
export function normalizeTwitterAvatarUrl(
  url: string | null | undefined,
): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    // 1) X CDN: _mini(24px) / _normal(48px) / _bigger(73px) / _200x200 を _400x400 に引き上げる
    if (parsed.hostname === "pbs.twimg.com" || parsed.hostname === "abs.twimg.com") {
      parsed.pathname = parsed.pathname.replace(
        /_(mini|normal|bigger|200x200)(\.[a-z0-9]+)?$/i,
        "_400x400$2",
      );
      return parsed.toString();
    }

    // 2) Google OAuth アバター: =s96-c 等を =s400-c に引き上げる
    if (/^lh\d+\.googleusercontent\.com$/i.test(parsed.hostname)) {
      parsed.pathname = parsed.pathname.replace(/=s\d+(-c)?$/i, "=s400-c");
      return parsed.toString();
    }

    // 3) Clerk 画像プロキシ: 中身が X CDN なら直接 _400x400 に展開し、OAuth 画像なら 400x400 を指定する
    if (parsed.hostname === "img.clerk.com") {
      const src = decodeClerkProxySrc(trimmed);
      if (src) {
        const inner = new URL(src);
        if (inner.hostname === "pbs.twimg.com" || inner.hostname === "abs.twimg.com") {
          return normalizeTwitterAvatarUrl(src);
        }
        if (
          inner.hostname === "images.clerk.dev" &&
          (inner.pathname.startsWith("/oauth_x/") || inner.pathname.startsWith("/oauth_google/"))
        ) {
          if (!parsed.searchParams.has("width")) {
            parsed.searchParams.set("width", "400");
            parsed.searchParams.set("height", "400");
            parsed.searchParams.set("fit", "crop");
            parsed.searchParams.set("quality", "90");
          }
          return parsed.toString();
        }
      }
      return trimmed;
    }
  } catch {
    // URL パース失敗時は従来の文字列置換にフォールバック
  }

  return trimmed
    .replace(/_(mini|normal|bigger|200x200)(\.[a-z0-9]+)?$/i, "_400x400$2");
}

function decodeBase64Url(s: string): string | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    if (typeof globalThis.atob === "function") {
      const bin = globalThis.atob(padded);
      return decodeURIComponent(
        Array.from(bin, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""),
      );
    }
    const B = (globalThis as { Buffer?: { from(a: string, e: string): { toString(e: string): string } } }).Buffer;
    return B ? B.from(padded, "base64").toString("utf8") : null;
  } catch {
    return null;
  }
}

/**
 * Clerk の画像プロキシ（https://img.clerk.com/<base64url の JSON>）が指している元の URL。
 * プロキシでなければ null。
 */
export function decodeClerkProxySrc(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  try {
    const u = new URL(url);
    if (u.hostname !== "img.clerk.com") return null;
    const seg = u.pathname.split("/").filter(Boolean).pop();
    if (!seg) return null;
    const json = decodeBase64Url(seg);
    if (!json) return null;
    const parsed = JSON.parse(json) as { src?: unknown };
    return typeof parsed.src === "string" ? parsed.src : null;
  } catch {
    return null;
  }
}

/**
 * 一覧で直接使ってよい信頼済み OAuth アバター。
 * - X CDN（pbs.twimg.com / abs.twimg.com）
 * - Google OAuth アバター（lh*.googleusercontent.com）
 * - Clerk プロキシで、元が OAuth ログイン（oauth_x / oauth_google）か X CDN のもの。
 *   ★2026-12-24: これを弾いていたため @streamerfunch が unavatar の既定の絵（崩れた顔）になっていた。
 *   ★2027-01-02: X 未連携（Google 等）のユーザーも実アイコンを表示できるように oauth_google を許可。
 *   Clerk プロキシの中身が kimito OGP・アップロード画像のときは今までどおり使わない。
 */
export function isTrustedTwitterAvatarUrl(
  url: string | null | undefined,
): boolean {
  if (!url?.trim()) return false;
  try {
    const host = new URL(url).hostname;
    if (host === "pbs.twimg.com" || host === "abs.twimg.com") return true;
    if (/^lh\d+\.googleusercontent\.com$/i.test(host)) return true;
    const src = decodeClerkProxySrc(url);
    if (!src) return false;
    const inner = new URL(src);
    if (inner.hostname === "pbs.twimg.com" || inner.hostname === "abs.twimg.com") return true;
    if (/^lh\d+\.googleusercontent\.com$/i.test(inner.hostname)) return true;
    return (
      inner.hostname === "images.clerk.dev" &&
      (inner.pathname.startsWith("/oauth_x/") || inner.pathname.startsWith("/oauth_google/"))
    );
  } catch {
    return false;
  }
}

/** 一覧に使える実アバター URL のみ返す（kimito OGP は常に除外） */
export function pickBestProfileImage(
  ...candidates: (string | null | undefined)[]
): string | null {
  for (const candidate of candidates) {
    const normalized = normalizeTwitterAvatarUrl(candidate);
    if (normalized && !isKimitoGeneratedProfileImage(normalized)) {
      return normalized;
    }
  }
  return null;
}

/** 一覧カード用: X CDN 実画像のみ採用（Clerk / kimito プロキシは使わない） */
export function pickListAvatarImage(
  ...candidates: (string | null | undefined)[]
): string | null {
  for (const candidate of candidates) {
    const normalized = normalizeTwitterAvatarUrl(candidate);
    if (normalized && isTrustedTwitterAvatarUrl(normalized)) {
      return normalized;
    }
  }
  return null;
}

/**
 * X API が使えないときのフォールバック（pbs.twimg.com へリダイレクト）。
 * ★fallback=false: 取れないとき unavatar は既定の絵（崩れた顔）を返す。それを本人のアイコンとして出さないよう、
 *   取れなければ 404 にしてもらい、画面はイニシャルに落とす（2026-12-24 りんく「サムネイルが全然違う」）。
 */
export function buildTwitterAvatarFallbackUrl(
  username: string | null | undefined,
): string | null {
  const clean = normalizeTwitterUsername(username);
  if (!clean) return null;
  return `https://unavatar.io/x/${encodeURIComponent(clean)}?fallback=false`;
}

/** 一覧カード用: X CDN 実アバター → unavatar → null（kimito / Clerk プロキシは返さない） */
export function resolveListProfileImage(
  username: string | null | undefined,
  ...candidates: (string | null | undefined)[]
): string | null {
  return (
    pickListAvatarImage(...candidates) ??
    buildTwitterAvatarFallbackUrl(username)
  );
}
