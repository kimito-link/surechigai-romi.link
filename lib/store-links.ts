/**
 * アプリストアへのDL導線で使うURLを解決する。
 *
 * SSOT は app.config.json の stores。ここにIDを書き足せば導線が出る。
 * URLを画面側にハードコードしない（採番後の差し替え漏れが起きるため）。
 *
 * 重要: まだ配信していないストアのリンクは出さない。
 * 押しても「ページが見つかりません」になる導線は、無いより悪い。
 * - iOS:     iosPublished が true になるまで出さない
 * - Android: playAppId が空の間は出さない（Play Console 未登録）
 *
 * ★「IDがある＝公開済み」ではない（2026-08-14 修正）。
 *   ascAppId は審査を出す前から採番されるため、以前は「ascAppId があれば出す」
 *   にしていたが、その結果 App Store ボタンが未公開のまま表示され、
 *   押すと 404 に着地していた。共有リンクを踏んだ人が最初に触る導線がこれで、
 *   「無いより悪い導線」を自分で作っていた。
 *   公開の事実は ID の有無から推測せず、iosPublished で明示する。
 */
import { Platform } from "react-native";
import appConfig from "@/app.config.json";

const stores = appConfig.stores as {
  ascAppId?: string;
  /** App Store で実際に配信が始まったら true にする（採番済みでは true にしない） */
  iosPublished?: boolean;
  playAppId?: string;
  playPackageName?: string;
  /** App Store Connect の会社で1つの provider token（分かったら app.config.json の stores に足す） */
  appleProviderToken?: string;
};

export type StoreKind = "ios" | "android";

export type StoreLink = {
  kind: StoreKind;
  label: string;
  url: string;
};

/**
 * App Store の作品ページ。
 * ascAppId は審査前から確定しているが、URL が確定していることと
 * 「押して見られる」ことは別。配信開始の印（iosPublished）が立つまで出さない。
 */
export function iosStoreUrl(place?: string): string | null {
  if (stores.iosPublished !== true) return null;
  const id = (stores.ascAppId || "").trim();
  if (!id) return null;
  const base = `https://apps.apple.com/jp/app/id${id}`;
  if (!place) return base;
  // ct は30文字まで（App Store Connect の制限）
  const ct = `surechigai_web_${place}`.slice(0, 30);
  const pt = (stores.appleProviderToken || "").trim();
  return `${base}?ct=${encodeURIComponent(ct)}${pt ? `&pt=${encodeURIComponent(pt)}` : ""}&mt=8`;
}

/**
 * Google Play の作品ページ。
 * Play は packageName でURLが決まるが、ストア登録が済んでいない間は
 * 404 になるので playAppId（登録済みの印）が入るまで出さない。
 */
export function androidStoreUrl(place?: string): string | null {
  const registered = (stores.playAppId || "").trim();
  if (!registered) return null;
  const pkg = (stores.playPackageName || "").trim();
  if (!pkg) return null;
  const base = `https://play.google.com/store/apps/details?id=${pkg}`;
  if (!place) return base;
  // referrer は utm_* を URL エンコードして1つの値にする（Play のインストール計測）
  const referrer = encodeURIComponent(
    `utm_source=surechigai_web&utm_medium=${place}&utm_campaign=web_install`,
  );
  return `${base}&referrer=${referrer}`;
}

/**
 * 配信中のストアだけを返す。1つも無ければ空配列。
 * place を渡すと Web からの流入と置き場所の印（ct / referrer）が付く。
 */
export function availableStoreLinks(place?: string): StoreLink[] {
  const links: StoreLink[] = [];
  const ios = iosStoreUrl(place);
  if (ios) links.push({ kind: "ios", label: "App Store", url: ios });
  const android = androidStoreUrl(place);
  if (android) links.push({ kind: "android", label: "Google Play", url: android });
  return links;
}

/**
 * 閲覧環境に合う1件を優先して返す。
 * iPhone で見ている人に Google Play を出しても意味がないため、
 * UA から推定できる場合はそちらを先頭にする。
 */
export function preferredStoreLink(): StoreLink | null {
  const links = availableStoreLinks();
  if (links.length === 0) return null;

  const kind = guessViewerPlatform();
  if (kind) {
    const match = links.find((l) => l.kind === kind);
    if (match) return match;
  }
  return links[0];
}

/**
 * 閲覧者の環境を推定する。
 * ネイティブアプリ内なら Platform.OS が確実。
 * Web は UA から推定するが、外れても「両方出す」に落ちるだけで壊れない。
 */
export function guessViewerPlatform(): StoreKind | null {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  if (Platform.OS !== "web") return null;
  if (typeof navigator === "undefined") return null;

  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return null;
}

/**
 * すでにネイティブアプリの中で見ているか。
 * アプリ内で「アプリをダウンロード」を出すのは無意味なので、
 * 導線の表示可否の判定に使う。
 */
export function isInsideNativeApp(): boolean {
  return Platform.OS === "ios" || Platform.OS === "android";
}
