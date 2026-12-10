/**
 * 1200x630 の共有カード（地図）を用意する。
 *
 * ★この仕様は変えない（りんくさん 2026-12-01。CLAUDE.md「X 共有カード（OGP）の仕様」）:
 *   カードは /api/og が描く「地図全面＋ピン＋『〇〇にいるよ』の白ラベル＋左上のアプリ名バッジ」。
 *   ここではその画像を取ってきて JPEG（300KB 以下）にし、Blob に凍結するだけ。
 *
 * 経緯: 2026-10-24（023b405）に「紺の背景に地名だけ」の文字カードが入り、#119 で地図に戻した後も
 *   地図の取得が4秒を超えると文字カードに落ちていた（2026-12-01 の /s/YgK3MvrGsXcz で再発）。
 *   文字カードは廃止。地図が取れなければ null を返し、呼び出し側が /api/og の地図URLそのものを
 *   og:image にする。
 */
import sharp from "sharp";
import type { ShareCardImage, ShareCardRenderInput } from "./create-share-card.js";
import { SHARE_CARD_MAX_IMAGE_BYTES } from "./create-share-card.js";

const WIDTH = 1200;
const HEIGHT = 630;
/** /api/og はキャッシュが無いと 2〜5 秒かかる（2026-11-14 / 12-01 実測）。押した時点で作るときの上限。 */
const MAP_FETCH_TIMEOUT_MS = 5500;

export async function compressPng(png: Uint8Array): Promise<ShareCardImage | null> {
  let quality = 72;
  let jpeg = await sharp(png).jpeg({ quality, mozjpeg: true }).toBuffer();
  while (jpeg.length > SHARE_CARD_MAX_IMAGE_BYTES && quality > 35) {
    quality -= 8;
    jpeg = await sharp(png).jpeg({ quality, mozjpeg: true }).toBuffer();
  }
  if (jpeg.length > SHARE_CARD_MAX_IMAGE_BYTES) return null;
  return { body: jpeg, contentType: "image/jpeg" };
}

/** /api/og が描いた地図カードを取ってきて JPEG（300KB 以下）にする。失敗は null。 */
export async function fetchMapCardImage(
  url: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = MAP_FETCH_TIMEOUT_MS,
): Promise<ShareCardImage | null> {
  if (!url.startsWith("https://")) return null;
  const deadline = Date.now() + timeoutMs;
  // 地図のタイルが間に合わず夜景（紺）が返ったら、もう一度描かせる（2026-12-10 岡谷市で紺が凍結された）。
  // 2回目はタイルが温まっていて間に合う。夜景は CDN に60秒残るので、取り直しは別のURLにする
  // （/api/og は知らないクエリを無視するので、描かれる中身は同じ）。
  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (left < 500) return null;
    const target = attempt === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}retry=${attempt}`;
    try {
      const res = await fetchImpl(target, {
        headers: {
          Accept: "image/png,image/*",
          "User-Agent": "surechigai-share-card/1.0 (+https://surechigai.kimito.link)",
        },
        signal: AbortSignal.timeout(left),
      });
      if (!res.ok) return null;
      if (!(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
      // 夜景は凍結しない。凍結すると、そのポストのカードがずっと紺のままになる。
      if (res.headers.get("x-og-map") === "0") continue;
      const body = new Uint8Array(await res.arrayBuffer());
      if (body.byteLength === 0) return null;
      const meta = await sharp(body).metadata();
      if (meta.width !== WIDTH || meta.height !== HEIGHT) return null;
      return await compressPng(body);
    } catch {
      return null;
    }
  }
  return null;
}

export async function renderShareCardImage(
  input: ShareCardRenderInput,
): Promise<ShareCardImage | null> {
  // 文字だけのカード（紺の背景に地名）は描かない（2026-12-01。りんくさんの指示:
  // カードはいつも地図＋場所）。地図が取れなければ null を返し、呼び出し側が
  // /api/og の地図URLそのものを og:image にする。
  if (!input.mapImageUrl) return null;
  return fetchMapCardImage(input.mapImageUrl, fetch, input.mapTimeoutMs ?? MAP_FETCH_TIMEOUT_MS);
}
