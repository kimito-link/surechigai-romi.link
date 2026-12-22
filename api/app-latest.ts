/**
 * api/app-latest.ts
 *
 * App Store / Google Play で「いま入手できる」最新版を返す。
 * 古い版のアプリが起動時にこれを見て、更新を促す（lib/notifications/native-store-update.ts）。
 *
 * ★審査中の版は返さない。iTunes lookup も Play の作品ページも、公開済みの版しか載らない。
 * ★失敗は 200 + 版 null。クライアントは null なら何も出さない。
 * ★未解決 Promise を残さない（Vercel Functions は応答が詰まる）。
 */
import { parseItunesLookupVersion, parsePlayPageVersion } from "../shared/store-update.js";

export const config = { runtime: "edge" };

const BUNDLE_ID = "com.kimito.link.surechigai";
const FETCH_TIMEOUT_MS = 6_000;
/** ストアの公開は日に1回あるかどうか。1時間で十分新しく、ストアへの負荷も小さい */
const CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

async function fetchIosVersion(): Promise<string | null> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/lookup?bundleId=${BUNDLE_ID}&country=jp`,
      { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    return parseItunesLookupVersion(await res.json());
  } catch {
    return null;
  }
}

async function fetchAndroidVersion(): Promise<string | null> {
  try {
    const res = await fetch(
      `https://play.google.com/store/apps/details?id=${BUNDLE_ID}&hl=ja&gl=JP`,
      {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "ja" },
      },
    );
    if (!res.ok) return null;
    return parsePlayPageVersion(await res.text());
  } catch {
    return null;
  }
}

export default async function handler(): Promise<Response> {
  const [ios, android] = await Promise.all([fetchIosVersion(), fetchAndroidVersion()]);
  const complete = ios !== null && android !== null;
  return new Response(JSON.stringify({ ok: true, ios, android }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // 片方でも取れなかった応答は長く持たせない（次で回復させる）
      "Cache-Control": complete ? CACHE_CONTROL : "public, s-maxage=300",
    },
  });
}
