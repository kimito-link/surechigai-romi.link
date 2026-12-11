/**
 * api/u/[slug].ts
 *
 * 公開共有リンク /u/<slug> のクローラー向けメタHTMLを返す Vercel Function。
 * - slug から「最後の記録地点」を解決し、OGP/Twitter Card メタを生成。
 * - og:image は slug が座標解決できれば /api/og?... を直接指す（1ホップ・軽量 PNG）。
 *   解決できない場合は静的 /og-default.png にフォールバック（外部fetch依存を排除・2026-07-13）。
 * - 人間のブラウザは Expo SPA の /u/<slug> 地図画面へ（middleware は bot のみ rewrite）。
 *
 * 2026-12-10（古いポストの画像が X で「画像なし」になっていた件）:
 * - ?v=<記録時刻> 付きの URL は、その時の足あと（DB の行）で描く。以前は最新地点に化けていた。
 * - og:image は ?img=1（下の serveFrozenMapCard）。/api/og の地図を一度描いたら Blob に凍結し、
 *   X が数日おきに取り直しても描画を待たせない（Cloudflare 実測: 未キャッシュの描画 2.7〜5.4 秒で X が 499 切断）。
 *
 * 2026-12-11: 初めて取りに来たポストでは、まだ凍結が無く画像の取得が 3.4〜5.2 秒かかっていた
 * （Cloudflare 実測、12-10 の X の取得）。X は HTML の約 2〜3 秒後に画像を取りに来るので、
 * HTML を返した直後にこの関数の中で地図を描いて凍結しておく（warmFrozenMapCard）。
 * 画像の取得が先に着いても、同じ /api/og の URL なので CDN で描きかけに相乗りする。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDb } from "../../server/db/connection.js";
import { getShareInfoBySlug, getSharedFootprintAt } from "../../modules/encounter/db/queries.js";
import { compressPng } from "../../lib/ogp/render-share-card-image.js";
import {
  frozenOgCardExists,
  frozenOgCardPath,
  frozenOgCardUrl,
  ogUrlFromFrozenQuery,
  readFrozenOgCard,
  writeFrozenOgCard,
} from "../../lib/ogp/frozen-og-card.js";
import {
  buildOgRedirectImageTarget,
  parseShareLocationFromQuery,
  preferExplicitShareLocation,
  resolveShareDetailedPlace,
  type ShareLocationInfo,
} from "../../lib/ogp/share-meta.js";

const APP_ORIGIN = "https://surechigai.kimito.link";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** URL 属性用（& はエスケープしない — X/Facebook の og:image 取得互換） */
function escUrlAttr(url: string): string {
  return url.replace(/"/g, "&quot;");
}

const OG_RENDER_TIMEOUT_MS = 9_000;
const FROZEN_CACHE = "public, max-age=31536000, s-maxage=31536000, immutable";

type RenderedMapCard = { png: Uint8Array; hasMap: boolean };

/** /api/og の地図を取ってくる。取れなければ null */
async function renderOgMap(ogUrl: string): Promise<RenderedMapCard | null> {
  try {
    const r = await fetch(ogUrl, {
      headers: {
        Accept: "image/png,image/*",
        "User-Agent": "surechigai-og-freezer/1.0 (+https://surechigai.kimito.link)",
      },
      signal: AbortSignal.timeout(OG_RENDER_TIMEOUT_MS),
    });
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const png = new Uint8Array(await r.arrayBuffer());
    if (png.byteLength === 0) return null;
    return { png, hasMap: r.headers.get("x-og-map") === "1" };
  } catch {
    return null;
  }
}

/**
 * og:image の実体。凍結済みならそれを返し、無ければ /api/og を描いて JPEG にし、返してから凍結する。
 * 見た目は /api/og と同じ（CLAUDE.md ディレクティブ 0.7）。夜景（紺）に落ちた画像は凍結しない。
 */
async function serveFrozenMapCard(req: VercelRequest, res: VercelResponse): Promise<void> {
  const ogRaw = req.query.og;
  const ogUrl = ogUrlFromFrozenQuery(Array.isArray(ogRaw) ? ogRaw[0] : ogRaw);
  if (!ogUrl) {
    res.setHeader("Cache-Control", "public, max-age=60");
    res.redirect(302, `${APP_ORIGIN}/og-default.png`);
    return;
  }
  const path = frozenOgCardPath(ogUrl);
  const frozen = await readFrozenOgCard(path);
  if (frozen) {
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", FROZEN_CACHE);
    res.status(200).send(frozen);
    return;
  }

  const card = await renderOgMap(ogUrl);
  if (!card) {
    res.setHeader("Cache-Control", "public, max-age=60");
    res.redirect(302, ogUrl);
    return;
  }
  if (!card.hasMap) {
    // 地図が取れず夜景に落ちた。凍結せず短く返し、次の取得で描き直させる
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    res.status(200).send(Buffer.from(card.png));
    return;
  }
  const jpeg = await compressPng(card.png).catch(() => null);
  if (!jpeg) {
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.status(200).send(Buffer.from(card.png));
    return;
  }
  res.setHeader("Content-Type", jpeg.contentType);
  res.setHeader("Cache-Control", FROZEN_CACHE);
  res.status(200).send(Buffer.from(jpeg.body));
  // 返した後に凍結（失敗しても次回また描くだけ）
  await writeFrozenOgCard(path, jpeg);
}

/**
 * HTML を返した直後に、og:image の地図を先に描いて凍結しておく（2026-12-11）。
 * 凍結済みなら何もしない。夜景に落ちたら凍結しない（画像の取得側で描き直す）。
 * 失敗しても HTML は返し終わっているので、画像の取得が今まで通り描くだけ。
 */
async function warmFrozenMapCard(ogUrl: string): Promise<void> {
  const path = frozenOgCardPath(ogUrl);
  if (await frozenOgCardExists(path)) return;
  const card = await renderOgMap(ogUrl);
  if (!card?.hasMap) return;
  const jpeg = await compressPng(card.png).catch(() => null);
  if (jpeg) await writeFrozenOgCard(path, jpeg);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const slugParam = req.query.slug;
  const slug = Array.isArray(slugParam) ? slugParam[0] : slugParam;

  if (req.query.img != null) {
    await serveFrozenMapCard(req, res);
    return;
  }

  let title = "君斗りんくのすれ違ひ通信｜キミの現在地を刻む";
  let description =
    "位置情報で近くにいた人とすれ違える、無料のすれ違ひ通信。キミの現在地を刻もう。";
  let resolvedLocation: ShareLocationInfo | null = null;

  if (slug && /^[A-Za-z0-9]{1,16}$/.test(slug)) {
    try {
      const db = await getDb();
      if (db) {
        const info = await getShareInfoBySlug(db, slug, undefined, { ogpContext: true });
        let queryHint = parseShareLocationFromQuery(req.query);
        // ポストした時の足あとを DB から引く（正確な座標・詳しい住所）。本人が消したものは出さない
        let footprintHidden = false;
        if (queryHint?.recordedAt) {
          const fp = await getSharedFootprintAt(db, slug, queryHint.recordedAt);
          if (fp.status === "found") {
            queryHint = {
              area: fp.area,
              prefecture: fp.prefecture,
              address: fp.address,
              lat: fp.lat,
              lng: fp.lng,
              hasLocation: true,
              zoom: queryHint.zoom,
              recordedAt: fp.recordedAt,
            };
          } else if (fp.status === "hidden") {
            footprintHidden = true;
          }
        }
        const infoLocation: ShareLocationInfo | null = info
          ? {
              area: info.area,
              prefecture: info.prefecture,
              address: info.address,
              lat: info.lat,
              lng: info.lng,
              hasLocation: info.hasLocation,
              zoom: info.zoom,
              recordedAt: info.recordedAt,
            }
          : null;
        resolvedLocation = footprintHidden
          ? infoLocation
          : preferExplicitShareLocation(infoLocation, queryHint);

        if (info || resolvedLocation) {
          const who = info?.username ? `@${info.username}` : info?.name ?? "この人";
          // 「岡谷市」ではなくチェックイン画面と同じ詳しさで見せる（2026-07-31 の方針）。
          // address が無ければ市区町村へフォールバックする。
          const place =
            resolveShareDetailedPlace(resolvedLocation) ??
            resolveShareDetailedPlace(infoLocation) ??
            "どこか";
          title = `${who} は ${place} にいるよ｜君斗りんくのすれ違ひ通信`;
          description = `${place} で記録された足あと。キミの現在地を刻もう。`;
        }
      }
    } catch {
      // 解決失敗時は汎用メタにフォールバック
    }
  }

  const vRaw = req.query.v;
  const vHint = Array.isArray(vRaw) ? vRaw[0] : vRaw;
  const versionFromQuery =
    vHint != null && Number.isFinite(Number(vHint)) ? new Date(Number(vHint)) : null;

  const ogMapUrl =
    slug && /^[A-Za-z0-9]{1,16}$/.test(slug)
      ? buildOgRedirectImageTarget({
          origin: APP_ORIGIN,
          location: resolvedLocation,
          // name は付けない(2026-08-04)。ブラウザ側の事前ウォームは
          // ogp.getOrCreateShareSlug が返す warmImageUrl を叩くが、そちらは
          // skipUsernameLookup のため username を解決していない。ここで name を
          // 付けるとキャッシュキーが分裂してウォームが無効化する。
          // name は画像下部のハンドル行にしか出ないので、一致を優先する。
          username: null,
          version:
            resolvedLocation?.recordedAt?.getTime() ??
            versionFromQuery?.getTime() ??
            Date.now(),
        })
      : null;
  const hasMapImage = !!ogMapUrl && !!resolvedLocation?.hasLocation;
  const ogImage = !ogMapUrl
    ? `${APP_ORIGIN}/og-default.png`
    : hasMapImage && slug
      ? frozenOgCardUrl(slug, ogMapUrl)
      : ogMapUrl;
  const ogImageType = hasMapImage ? "image/jpeg" : "image/png";
  const pageUrl = slug ? `${APP_ORIGIN}/u/${slug}` : APP_ORIGIN;
  // 正規表現にしない（CodeQL: 「｜」が多数並ぶ入力で遅くなる指摘）
  const barAt = title.indexOf("｜");
  const imageAlt = (barAt >= 0 ? title.slice(0, barAt) : title).trim();

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, max-age=300, s-maxage=300, stale-while-revalidate=86400",
  );
  res.status(200).send(`<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(description)}" />
<link rel="canonical" href="${escUrlAttr(pageUrl)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="君斗りんくのすれ違ひ通信" />
<meta property="og:title" content="${escHtml(title)}" />
<meta property="og:description" content="${escHtml(description)}" />
<meta property="og:url" content="${escUrlAttr(pageUrl)}" />
<meta property="og:image" content="${escUrlAttr(ogImage)}" />
<meta property="og:image:secure_url" content="${escUrlAttr(ogImage)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:type" content="${ogImageType}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escHtml(title)}" />
<meta name="twitter:description" content="${escHtml(description)}" />
<meta name="twitter:image" content="${escUrlAttr(ogImage)}" />
<meta name="twitter:image:alt" content="${escHtml(imageAlt)}" />
</head>
<body></body>
</html>`);

  // X は HTML の 2〜3 秒後に画像を取りに来る。その前に描き始めて、初回の取得を待たせない
  if (hasMapImage && ogMapUrl) {
    await warmFrozenMapCard(ogMapUrl).catch(() => undefined);
  }
}
