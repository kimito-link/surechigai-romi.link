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

/** X の _normal / _bigger を高解像度に揃える */
export function normalizeTwitterAvatarUrl(
  url: string | null | undefined,
): string | null {
  if (!url?.trim()) return null;
  return url.replace("_normal", "_400x400").replace("_bigger", "_400x400");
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
 * 一覧で直接使ってよい X のアバター。
 * - X CDN（pbs.twimg.com）
 * - Clerk プロキシで、元が X ログインのときに Clerk が保存した X のアイコン（images.clerk.dev/oauth_x/）か X CDN のもの。
 *   ★2026-12-24: これを弾いていたため @streamerfunch が unavatar の既定の絵（崩れた顔）になっていた。
 *   Clerk プロキシの中身が kimito OGP・アップロード画像のときは今までどおり使わない。
 */
export function isTrustedTwitterAvatarUrl(
  url: string | null | undefined,
): boolean {
  if (!url?.trim()) return false;
  try {
    const host = new URL(url).hostname;
    if (host === "pbs.twimg.com" || host === "abs.twimg.com") return true;
    const src = decodeClerkProxySrc(url);
    if (!src) return false;
    const inner = new URL(src);
    if (inner.hostname === "pbs.twimg.com" || inner.hostname === "abs.twimg.com") return true;
    return inner.hostname === "images.clerk.dev" && inner.pathname.startsWith("/oauth_x/");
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
