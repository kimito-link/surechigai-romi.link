/**
 * ご近所の「ゆずります・さがしてます・手伝って」を 𝕏 で回す（2026-12-05 りんくさん）。
 *
 * ジモティーのような地元のやりとりを、DB も 𝕏 の有料 API も使わずに作る。
 * 投稿も閲覧も 𝕏 で完結させ、相手の人柄は 𝕏 のプロフィールと過去の投稿で見てもらう。
 * トイレ情報（lib/nearby-ride/types.ts の TOILET_HASHTAG）と同じ作り。
 *
 * ★投稿に URL は添えない。説明ページの og:image は渋谷の見本地図で、
 *   ご近所の投稿に付くと「渋谷の話」と誤解されるため。
 * ★運営はやりとりを仲立ちしない。お金・報酬の絡む依頼や売買の仲介は扱わない。
 */

export const JIMOTO_HASHTAG = "すれ違ひジモト";

export const JIMOTO_KINDS = [
  { id: "give", label: "ゆずります" },
  { id: "want", label: "さがしてます" },
  { id: "help", label: "手伝って" },
] as const;

export type JimotoKind = (typeof JIMOTO_KINDS)[number]["id"];

/** 下書きの最後に入れるトラブル防止の一行（運営は仲立ちしない） */
export const JIMOTO_NOTICE = "※お金・報酬のやりとり、売買の仲介はしません（運営は仲立ちしません）";

/**
 * 𝕏 で探しやすい地名。市区町村名（例: "大町市"・"町田市"）をそのまま使う。
 * 住所や店名が入りうる placeLabel は使わない（呼び出し元から municipality だけ渡す）。
 * 投稿と検索で同じ語を使えば、言い方のばらつきで見つからないことが減る。
 */
export function jimotoArea(municipality: string | null | undefined): string | null {
  const t = municipality?.trim();
  return t ? t : null;
}

/** 下書きの本文。受け渡しは自宅ではなく駅やお店を案内する。 */
export function jimotoPostText(kind: JimotoKind, municipality: string | null | undefined): string {
  const area = jimotoArea(municipality);
  const label = JIMOTO_KINDS.find((k) => k.id === kind)?.label ?? "ゆずります";
  const where = area ? `${area}のあたり` : "このあたり";
  const what = kind === "help" ? "手伝ってほしいこと（報酬つきの依頼はしないでね）" : "もの";
  return `【${label}】${where}\n${what}：\n受け渡し：駅やお店など（自宅以外）\n${JIMOTO_NOTICE}\n`;
}

/** 𝕏 でこの近くのジモト投稿を探す URL（新しい順） */
export function jimotoSearchUrl(municipality: string | null | undefined): string {
  const area = jimotoArea(municipality);
  const q = area ? `#${JIMOTO_HASHTAG} ${area}` : `#${JIMOTO_HASHTAG}`;
  return `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
}
