/**
 * 紺のまま凍結された古い共有カード（/s/<id>）を、取りに来たときに地図カードで凍結し直す。2026-12-14。
 *
 * 経緯: 12-01 以前は地図が4秒で取れないと紺の文字カードを凍結していた（/s/YgK3MvrGsXcz、諏訪市）。
 *   12-10 以前は夜景（紺）も凍結していた（/s/Q9VswXtd5Thn、岡谷市）。作りは直したが、
 *   すでに凍結された画像はそのまま X に出続けていた。
 *
 * ★カードの見た目は変えない（CLAUDE.md ディレクティブ 0.7）。/api/og の地図を、カードを作った時点の
 *   足あと（正確な座標）で描き直して置き換えるだけ。地図が取れなければ /api/og の地図URLへ送る。
 *   足あとが見つからない・カードの地名と合わないときは、別の場所を描かないよう今の画像のまま。
 */
import type { CardKind } from "./card-kind.js";
import type { ShareCardImage } from "./create-share-card.js";
import { buildOgRedirectImageTarget } from "./share-meta.js";

const APP_ORIGIN = "https://surechigai.kimito.link";

/**
 * これより前に作られたカードだけ画素を調べる。12-10 の #203（0e70e92）以降は、
 * 夜景や文字カードを凍結しない作りになっている（その日の終わりで区切って余裕を持たせる）。
 */
export const HEAL_CARDS_CREATED_BEFORE = new Date("2026-12-11T00:00:00Z");

/** 凍結し直した画像の置き場所の別名（share-cards/<id>-r1.jpg） */
export const HEALED_VARIANT = "r1";

export function mayNeedHealing(createdAt: Date): boolean {
  return createdAt.getTime() < HEAL_CARDS_CREATED_BEFORE.getTime();
}

/**
 * og:image の URL。古いカードには r=1 を付け、X が手元に持っている紺の画像を使い回さず
 * 取り直すようにする（X は画像を URL ごとに覚えている）。新しいカードは今までどおり。
 */
export function shareCardImageUrlFor(id: string, createdAt: Date, origin = APP_ORIGIN): string {
  return `${origin}/api/s/${id}?img=1${mayNeedHealing(createdAt) ? "&r=1" : ""}`;
}

export type HealCard = {
  id: string;
  createdAt: Date;
};

export type HealFootprint = {
  area: string | null;
  prefecture: string | null;
  address: string | null;
  lat: number;
  lng: number;
  recordedAt: Date;
};

export type HealDeps = {
  kindOf: (image: Uint8Array) => Promise<CardKind | null>;
  footprint: () => Promise<HealFootprint | null>;
  renderMap: (ogUrl: string) => Promise<ShareCardImage | null>;
  upload: (id: string, image: ShareCardImage) => Promise<string | null>;
  saveImageUrl: (id: string, url: string) => Promise<void>;
};

export type HealResult =
  /** 今の画像のままでよい（地図カード・新しいカード・描き直す材料が無い） */
  | { action: "keep" }
  /** 描き直した地図カード */
  | { action: "healed"; image: ShareCardImage; imageUrl: string | null }
  /** 描き直しが間に合わない。/api/og の地図そのものへ送る */
  | { action: "redirect"; ogUrl: string };

/** カードを作った時点の足あとで描く /api/og の URL（createShareCard と同じ組み立て・正確な座標） */
export function healOgUrl(fp: HealFootprint, origin = APP_ORIGIN): string {
  return buildOgRedirectImageTarget({
    origin,
    location: {
      area: fp.area,
      prefecture: fp.prefecture,
      address: fp.address,
      lat: fp.lat,
      lng: fp.lng,
      hasLocation: true,
      zoom: 14,
      recordedAt: fp.recordedAt,
    },
    username: null,
    version: fp.recordedAt.getTime(),
  });
}

export async function healShareCard(
  card: HealCard,
  frozen: Uint8Array,
  deps: HealDeps,
): Promise<HealResult> {
  if (!mayNeedHealing(card.createdAt)) return { action: "keep" };
  const kind = await deps.kindOf(frozen);
  if (kind !== "navy-text" && kind !== "night") return { action: "keep" };
  const fp = await deps.footprint().catch(() => null);
  if (!fp) return { action: "keep" };
  const ogUrl = healOgUrl(fp);
  const image = await deps.renderMap(ogUrl).catch(() => null);
  if (!image) return { action: "redirect", ogUrl };
  const imageUrl = await deps.upload(card.id, image).catch(() => null);
  if (imageUrl) {
    try {
      await deps.saveImageUrl(card.id, imageUrl);
    } catch {
      // 置き換えの記録に失敗しても、描けた地図は返す（次の取得でもう一度描く）
    }
  }
  return { action: "healed", image, imageUrl };
}
