/**
 * /e/<id>（イベントの「当日公式ページ」）を X などのクローラーに見せるメタ HTML。
 * 人間は middleware を素通りして Expo の app/e/[id].tsx を開く。
 *
 * - og:image はいつもの /api/og の地図カード（CLAUDE.md ディレクティブ 0.7）。
 *   ピンは会場の正確な座標（説明文の「座標:」行か Google マップ URL。丸めない）。
 * - 限定公開（unlisted）は会場を伏せる約束なので、地図も会場名も出さない。
 * - 2026-12-23 課金会議の決定: まず無料で試す。主催者・参加者とも無料。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDb } from "../../server/db/connection.js";
import { getEventById } from "../../modules/event/db/queries.js";
import { eventDescriptionForDisplay, extractVenueCoordinates, formatEventWhenJst } from "../../modules/event/core/event-day.js";
import { buildOgRedirectImageTarget } from "../../lib/ogp/share-meta.js";

const APP_ORIGIN = "https://surechigai.kimito.link";
const SITE = "君斗りんくのすれ違ひ通信";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** URL 属性用（& はエスケープしない — X の og:image 取得互換。api/u と同じ） */
function escUrlAttr(url: string): string {
  return url.replace(/"/g, "&quot;");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const raw = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const id = raw && /^\d{1,9}$/.test(raw) ? Number(raw) : null;

  let title = `会場のいま｜${SITE}`;
  let description = "イベント当日の会場と、参加表明の人数。着いたら現在地を刻もう。";
  let ogImage = `${APP_ORIGIN}/og-default.png`;
  let ogImageType = "image/png";

  if (id != null) {
    try {
      const db = await getDb();
      const ev = db ? await getEventById(db, id) : null;
      if (ev && ev.status !== "canceled") {
        const when = formatEventWhenJst(ev.startAt, ev.endAt);
        const isPublic = ev.visibility === "public";
        const venue = isPublic ? ev.venueName : null;
        title = `${ev.title}｜${SITE}`;
        // 説明文（「非公式の案内です」などの断り書きを含む）を先頭に出す。座標の行は外す
        const note = eventDescriptionForDisplay(ev.description).replace(/\n/g, " ");
        description = [[when, venue].filter(Boolean).join(" ・ "), note].filter(Boolean).join(" ／ ").slice(0, 280);
        const coords = isPublic ? extractVenueCoordinates(ev.description) : null;
        if (coords) {
          ogImage = buildOgRedirectImageTarget({
            origin: APP_ORIGIN,
            location: {
              area: venue ?? ev.prefecture ?? null,
              prefecture: ev.prefecture ?? null,
              address: null,
              lat: coords.lat,
              lng: coords.lng,
              hasLocation: true,
              zoom: 16,
              recordedAt: null,
            },
            username: null,
            version: new Date(ev.updatedAt).getTime(),
          });
          ogImageType = "image/png";
        }
      }
    } catch {
      // 汎用メタにフォールバック
    }
  }

  const pageUrl = id != null ? `${APP_ORIGIN}/e/${id}` : `${APP_ORIGIN}/events`;
  const barAt = title.indexOf("｜");
  const imageAlt = (barAt >= 0 ? title.slice(0, barAt) : title).trim();

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300, stale-while-revalidate=3600");
  res.status(200).send(`<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(description)}" />
<link rel="canonical" href="${escUrlAttr(pageUrl)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="${SITE}" />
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
}
