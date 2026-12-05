/**
 * ご近所の「ゆずります・さがしてます・手伝って」を 𝕏 で回す（2026-12-05 りんくさん）。
 *
 * ジモティーのような地元のやりとりを、DB も 𝕏 の有料 API も使わずに作る。
 * 投稿も閲覧も 𝕏 で完結させ、相手の人柄は 𝕏 のプロフィールと過去の投稿で見てもらう。
 * トイレ情報（lib/nearby-ride/types.ts の TOILET_HASHTAG）と同じ作り。
 */

export const JIMOTO_HASHTAG = "すれ違ひジモト";

/**
 * 投稿に添える URL。見た人をアプリ説明ページへ（?from=x で流入を日次件数に数える）。
 * 正確な座標は付けない（受け渡しは自宅以外で、という案内と揃える）。
 */
export const JIMOTO_SHARE_URL = "https://surechigai.kimito.link/lp/simple/?from=x";

export const JIMOTO_KINDS = [
  { id: "give", label: "ゆずります" },
  { id: "want", label: "さがしてます" },
  { id: "help", label: "手伝って" },
] as const;

export type JimotoKind = (typeof JIMOTO_KINDS)[number]["id"];

/**
 * 𝕏 で探しやすい地名（市区町村まで）。
 * 投稿と検索で同じ語を使えば、言い方のばらつきで見つからないことが減る。
 * 例: "渋谷区道玄坂二丁目" → "渋谷区"、"札幌市中央区大通西" → "札幌市"
 */
export function jimotoArea(placeLabel: string | null): string | null {
  if (!placeLabel) return null;
  const t = placeLabel.trim();
  if (!t) return null;
  const m = t.match(/^(.+?[市区町村])/);
  return m ? m[1] : t;
}

/** 下書きの本文。受け渡しは自宅ではなく駅やお店を案内する。 */
export function jimotoPostText(kind: JimotoKind, placeLabel: string | null): string {
  const area = jimotoArea(placeLabel);
  const label = JIMOTO_KINDS.find((k) => k.id === kind)?.label ?? "ゆずります";
  const where = area ? `${area}のあたり` : "このあたり";
  const what = kind === "help" ? "手伝ってほしいこと" : "もの";
  return `【${label}】${where}\n${what}：\n受け渡し：駅やお店など（自宅以外）\n`;
}

/** 𝕏 でこの近くのジモト投稿を探す URL（新しい順） */
export function jimotoSearchUrl(placeLabel: string | null): string {
  const area = jimotoArea(placeLabel);
  const q = area ? `#${JIMOTO_HASHTAG} ${area}` : `#${JIMOTO_HASHTAG}`;
  return `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
}
