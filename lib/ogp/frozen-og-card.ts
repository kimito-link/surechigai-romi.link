/**
 * /u/<slug> の OGP 地図画像を Vercel Blob に凍結して、2回目以降は描かずに返す。2026-12-10。
 *
 * 経緯: X に貼られた古いポストの画像が「画像なし」アイコンになっていた（りんくさん報告、
 *   こん太さんの 2026-08-23 の茅野市のポスト）。Cloudflare のログでは X の画像取得が
 *   /api/og に来て、キャッシュが無いと描画に 2.7〜5.4 秒かかり、X が途中で切断（499）していた。
 *   X は数日おきにカードを取り直すので、CDN から落ちた古いポストほど毎回この遅い描画を踏む。
 *
 * ★カードの見た目は変えない（CLAUDE.md ディレクティブ 0.7）。/api/og の地図を JPEG にして置くだけ。
 *   地図が取れずに夜景（紺）に落ちた画像は fetchMapCardImage が null を返すので凍結しない。
 */
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import type { ShareCardImage } from "./create-share-card.js";

const APP_ORIGIN = "https://surechigai.kimito.link";
const BLOB_TIMEOUT_MS = 2500;

function blobAuth(): { token: string | undefined } | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() || undefined;
  if (!token && !process.env.BLOB_STORE_ID?.trim()) return null;
  return { token };
}

/**
 * /api/og の地図 URL か（自分のドメインの /api/og だけを受け付ける）。
 * 凍結画像の入口に任意 URL を渡されて、よそを取りに行かないための確認。
 */
export function isOwnOgMapUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === APP_ORIGIN && u.pathname === "/api/og" && u.searchParams.has("lat");
  } catch {
    return false;
  }
}

/** 同じ地図（同じ /api/og のクエリ）なら同じ置き場所。クエリの並びは組み立て側で固定されている */
export function frozenOgCardPath(ogUrl: string): string {
  const query = new URL(ogUrl).search;
  const hash = createHash("sha256").update(query).digest("hex").slice(0, 40);
  return `og-cards/${hash}.jpg`;
}

/** /api/u/<slug>?img=1&og=<...> — og:image に出す自分のドメインの URL */
export function frozenOgCardUrl(slug: string, ogUrl: string): string {
  const params = new URLSearchParams({ img: "1", og: new URL(ogUrl).search.slice(1) });
  return `${APP_ORIGIN}/api/u/${slug}?${params.toString()}`;
}

/** img=1 のリクエストから /api/og の URL を組み直す。不正なら null */
export function ogUrlFromFrozenQuery(og: string | undefined): string | null {
  if (!og || og.length > 1000) return null;
  const url = `${APP_ORIGIN}/api/og?${og}`;
  return isOwnOgMapUrl(url) ? url : null;
}

/** 凍結済みなら JPEG のバイト列。無い・取れないなら null */
export async function readFrozenOgCard(path: string): Promise<Buffer | null> {
  const auth = blobAuth();
  if (!auth) return null;
  try {
    const { head } = await import("@vercel/blob");
    const meta = await head(path, {
      token: auth.token,
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    if (!meta.url.startsWith("https://")) return null;
    const res = await fetch(meta.url, { signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
    if (!res.ok) return null;
    const body = Buffer.from(await res.arrayBuffer());
    return body.byteLength > 0 ? body : null;
  } catch {
    return null;
  }
}

/**
 * 凍結済みかだけを見る（中身は取らない）。HTML を返した直後の先回り描画で、
 * 描く必要があるかの判定に使う。分からないときは false（＝描いてよい）。
 */
export async function frozenOgCardExists(path: string): Promise<boolean> {
  const auth = blobAuth();
  if (!auth) return false;
  try {
    const { head } = await import("@vercel/blob");
    const meta = await head(path, {
      token: auth.token,
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    return meta.size > 0;
  } catch {
    return false;
  }
}

export async function writeFrozenOgCard(path: string, image: ShareCardImage): Promise<boolean> {
  const auth = blobAuth();
  if (!auth) return false;
  try {
    const { put } = await import("@vercel/blob");
    await put(path, Buffer.from(image.body), {
      access: "public",
      token: auth.token,
      contentType: image.contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000,
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}
