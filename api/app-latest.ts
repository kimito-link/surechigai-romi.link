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
import {
  parseItunesLookupVersion,
  parsePlayPageVersion,
  releaseNoteHeadline,
} from "../shared/store-update.js";

export const config = { runtime: "edge" };

const BUNDLE_ID = "com.kimito.link.surechigai";
const FETCH_TIMEOUT_MS = 6_000;
/**
 * 公開から案内までの遅れを小さくするため短めに持つ（2026-12-25: 1時間＋古い写しを1日返しうる設定では
 * iOS 1.0.5 公開後も 1.0.4 を返していた）。5分ならストアへの取得も地域ごとに5分に1回まで。
 */
const CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=300";

type IosLatest = { version: string | null; notes: string | null };

async function fetchIos(): Promise<IosLatest> {
  try {
    const res = await fetch(
      // ★2026-12-25: 1.0.5 公開の30分後も、こちらの取得だけ 1.0.4 が返った（Apple 側の CDN の古い写し）。
      // 分ごとに変わる値を足して、古い写しを避ける。
      `https://itunes.apple.com/lookup?bundleId=${BUNDLE_ID}&country=jp&t=${Math.floor(Date.now() / 60_000)}`,
      { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
    );
    if (!res.ok) return { version: null, notes: null };
    const body = (await res.json()) as { results?: Array<{ releaseNotes?: unknown }> };
    return {
      version: parseItunesLookupVersion(body),
      notes: releaseNoteHeadline(body.results?.[0]?.releaseNotes),
    };
  } catch {
    return { version: null, notes: null };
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
  const [iosLatest, android] = await Promise.all([fetchIos(), fetchAndroidVersion()]);
  const ios = iosLatest.version;
  // リリースノートは iOS と Play で共通（release-notes/CURRENT-ja.txt）。
  // Play の作品ページからは読みにくいので、同じ版のときだけ iOS の一言を使う。
  const notes = {
    ios: iosLatest.notes,
    android: android !== null && android === ios ? iosLatest.notes : null,
  };
  const complete = ios !== null && android !== null;
  return new Response(JSON.stringify({ ok: true, ios, android, notes }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // 片方でも取れなかった応答は長く持たせない（次で回復させる）
      "Cache-Control": complete ? CACHE_CONTROL : "public, s-maxage=60",
    },
  });
}
