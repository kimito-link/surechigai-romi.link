/**
 * /s/<id> のクローラー向けメタHTML。
 * 画像は保存済みの静的URLを指すだけなので、ここで描画しない。
 * 人間のブラウザは middleware が ?go=1 へ送り、ここでカードを共有した人の /u/<slug> へ 302 する。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDb } from "../../server/db/connection.js";
import {
  getShareCardById,
  getShareCardFootprint,
  getShareCardOwnerSlug,
  updateShareCardImageUrl,
} from "../../server/db/share-cards.js";
import { cardKindOf } from "../../lib/ogp/card-kind.js";
import { HEALED_VARIANT, healShareCard, shareCardImageUrlFor } from "../../lib/ogp/heal-share-card.js";
import { fetchMapCardImage } from "../../lib/ogp/render-share-card-image.js";
import { uploadShareCardImage } from "../../lib/ogp/upload-share-card-image.js";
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
      imageUrl: row.imageUrl.startsWith("https://")
        ? shareCardImageUrlFor(row.id, row.createdAt)
        : row.imageUrl,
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

/** 凍結し直すときに地図を待つ上限。X は画像を数秒で諦めるが、描けた地図は次の取得から凍結済みで速い。 */
const HEAL_MAP_TIMEOUT_MS = 8_000;
const FROZEN_CACHE = "public, max-age=31536000, s-maxage=31536000, immutable";

async function serveCardImage(id: string, res: VercelResponse): Promise<void> {
  let row: Awaited<ReturnType<typeof getShareCardById>> | null = null;
  let db: Awaited<ReturnType<typeof getDb>> = null;
  if (/^[A-Za-z0-9]{1,16}$/.test(id) && !isStaticShareCardId(id)) {
    try {
      db = await getDb();
      row = db ? await getShareCardById(db, id) : null;
    } catch {
      row = null;
    }
  }
  const source = row?.imageUrl?.startsWith("https://") ? row.imageUrl : null;
  if (row && source) {
    try {
      const upstream = await fetch(source, {
        headers: { Accept: "image/*", "User-Agent": "surechigai-share-card-proxy/1.0" },
        signal: AbortSignal.timeout(15_000),
      });
      const type = upstream.headers.get("content-type") ?? "";
      if (upstream.ok && type.startsWith("image/")) {
        const body = Buffer.from(await upstream.arrayBuffer());
        // 12-10 以前に紺（文字カード・夜景）で凍結されたカードは、地図で凍結し直す（2026-12-14）。
        const card = row;
        const conn = db;
        const healed = await healShareCard(card, body, {
          kindOf: cardKindOf,
          footprint: async () => (conn ? getShareCardFootprint(conn, card) : null),
          renderMap: (ogUrl) => fetchMapCardImage(ogUrl, fetch, HEAL_MAP_TIMEOUT_MS),
          upload: (cardId, image) => uploadShareCardImage(cardId, image, HEALED_VARIANT),
          saveImageUrl: async (cardId, url) => {
            if (conn) await updateShareCardImageUrl(conn, cardId, url);
          },
        });
        if (healed.action === "healed") {
          res.setHeader("Content-Type", healed.image.contentType);
          res.setHeader("Cache-Control", FROZEN_CACHE);
          res.status(200).send(Buffer.from(healed.image.body));
          return;
        }
        if (healed.action === "redirect") {
          // 地図の描画が間に合わない。紺の画像は出さず、/api/og の地図そのものへ（次の取得でまた凍結を試す）
          res.setHeader("Cache-Control", "public, max-age=60");
          res.redirect(302, healed.ogUrl);
          return;
        }
        res.setHeader("Content-Type", type);
        // カードは凍結済み（同じ id の画像は変わらない）なので長くキャッシュしてよい。
        res.setHeader("Cache-Control", FROZEN_CACHE);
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

/**
 * 人がカードを押したときの行き先。共有した人の /u/<slug>（「@〇〇 とすれ違ってみませんか」＋ストア導線）。
 * 引けない・停止中のときは今までどおりトップ。どちらも ?from=share を付け、ログイン完了まで流入元を運ぶ。
 */
export async function resolveShareLandingPath(id: string): Promise<string> {
  const fallback = "/?from=share";
  if (!/^[A-Za-z0-9]{1,16}$/.test(id) || isStaticShareCardId(id)) return fallback;
  try {
    const db = await getDb();
    if (!db) return fallback;
    const slug = await getShareCardOwnerSlug(db, id);
    return slug && /^[A-Za-z0-9]{1,16}$/.test(slug) ? `/u/${slug}?from=share` : fallback;
  } catch {
    return fallback;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const raw = req.query.id;
  const id = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  if (req.query.go != null) {
    const path = await resolveShareLandingPath(id);
    res.setHeader("Cache-Control", "private, no-store");
    res.redirect(302, `${APP_ORIGIN}${path}`);
    return;
  }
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
