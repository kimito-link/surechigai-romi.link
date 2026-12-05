/**
 * /s/<id> のクローラー向けメタHTML。
 * 画像は保存済みの静的URLを指すだけなので、ここで描画しない。
 * 人間のブラウザは middleware がアプリ本体へリダイレクトする。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDb } from "../../server/db/connection.js";
import { getShareCardById } from "../../server/db/share-cards.js";
import {
  buildShareCardDescription,
  buildShareCardMetaHtml,
  isStaticShareCardId,
  shareCardResponseHeaders,
  staticShareCardView,
  staticShareImageUrl,
  type ShareCardMetaInput,
} from "../../lib/ogp/share-card-meta.js";
import { toPublicPlace } from "../../lib/ogp/sanitize-public-place.js";

const APP_ORIGIN = "https://surechigai.kimito.link";

export async function resolveShareCardView(id: string): Promise<ShareCardMetaInput> {
  if (!/^[A-Za-z0-9]{1,16}$/.test(id) || isStaticShareCardId(id)) {
    return staticShareCardView(isStaticShareCardId(id) ? id : "default");
  }
  try {
    const db = await getDb();
    if (!db) return staticShareCardView("default");
    const row = await getShareCardById(db, id);
    if (!row) return staticShareCardView("default");
    const place = toPublicPlace({
      address: row.areaText,
      area: row.areaText,
      prefecture: row.areaText,
    });
    return {
      title: row.title,
      description: buildShareCardDescription(row.areaText),
      // 画像も自分のドメインから返す（Blob のドメインは Vercel のボット確認に掛かることがあり、
      // X が下書きで取りに来たときに画像が取れない恐れがある。2026-12-01）。
      imageUrl: row.imageUrl.startsWith("https://") ? shareCardImageProxyUrl(row.id) : row.imageUrl,
      pageUrl: `${APP_ORIGIN}/s/${row.id}`,
      fallbackImageUrl: staticShareImageUrl(place.prefecture),
    };
  } catch {
    return staticShareCardView("default");
  }
}

/** /s/<id> の og:image。自分のドメインで画像を返す（api/s/[id].ts の ?img=1）。 */
export function shareCardImageProxyUrl(id: string): string {
  return `${APP_ORIGIN}/api/s/${id}?img=1`;
}

async function serveCardImage(id: string, res: VercelResponse): Promise<void> {
  let source: string | null = null;
  if (/^[A-Za-z0-9]{1,16}$/.test(id) && !isStaticShareCardId(id)) {
    try {
      const db = await getDb();
      const row = db ? await getShareCardById(db, id) : null;
      if (row?.imageUrl?.startsWith("https://")) source = row.imageUrl;
    } catch {
      source = null;
    }
  }
  if (source) {
    try {
      const upstream = await fetch(source, {
        headers: { Accept: "image/*", "User-Agent": "surechigai-share-card-proxy/1.0" },
        signal: AbortSignal.timeout(15_000),
      });
      const type = upstream.headers.get("content-type") ?? "";
      if (upstream.ok && type.startsWith("image/")) {
        const body = Buffer.from(await upstream.arrayBuffer());
        res.setHeader("Content-Type", type);
        // カードは凍結済み（同じ id の画像は変わらない）なので長くキャッシュしてよい。
        res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
        res.status(200).send(body);
        return;
      }
    } catch {
      // 下の既定画像へ
    }
  }
  res.setHeader("Cache-Control", "public, max-age=60");
  res.redirect(302, `${APP_ORIGIN}/og-default.png`);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const raw = req.query.id;
  const id = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  if (req.query.img != null) {
    await serveCardImage(id, res);
    return;
  }
  const view = await resolveShareCardView(id);
  for (const [key, value] of Object.entries(shareCardResponseHeaders())) {
    res.setHeader(key, value);
  }
  res.status(200).send(buildShareCardMetaHtml(view));
}
