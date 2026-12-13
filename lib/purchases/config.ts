/**
 * lib/purchases/config.ts
 *
 * アプリ内課金（RevenueCat 経由の App Store / Google Play 課金）を有効にするかの判定。純粋関数＋環境変数の読み取りだけ。
 *
 * ★フェイルクローズ: 次の3つがそろわない限り、アプリに課金の文言・ボタンは出ない。
 *   1. EXPO_PUBLIC_IAP_ENABLED=1（ストアで商品の審査が通り、売ってよいと決めた印）
 *   2. その機種の RevenueCat 公開 API キー（iOS は appl_、Android は goog_ で始まる）
 *   3. ネイティブ（iOS / Android）で動いている
 *   EXPO_PUBLIC_ はビルド時に埋め込まれるので、切り替えには新しいビルドが要る。
 *
 * 基盤を RevenueCat にした理由は docs/monetization-DESIGN.md C-3 と docs/ENTITLEMENTS.md。
 * 購入の真実はストアにあり、権利の正本は自前 DB（premium_entitlements）なので、
 * 将来 RevenueCat をやめてもユーザーは買い直さずに済む（webhook を差し替えるだけ）。
 */

/** RevenueCat のダッシュボードで作るエンタイトルメントの ID */
export const PREMIUM_ENTITLEMENT_ID = "premium";

export type PurchaseEnv = {
  enabled?: string | null;
  iosApiKey?: string | null;
  androidApiKey?: string | null;
};

export type PurchaseConfig = {
  /** この機種で購入ボタンを出してよいか */
  enabled: boolean;
  /** RevenueCat の公開 API キー（enabled のときだけ入る） */
  apiKey: string | null;
};

/** 公開 API キーの形の確かめ。取り違え（iOS に Android のキー等）や秘密鍵の誤設定を弾く */
export function isValidPublicApiKey(platform: "ios" | "android", key: string | null | undefined): boolean {
  if (!key) return false;
  const k = key.trim();
  const prefix = platform === "ios" ? "appl_" : "goog_";
  return k.startsWith(prefix) && k.length > prefix.length + 8;
}

/** アプリ内課金の販売を始めた印が立っているか（Web の案内文の切り替えにも使う） */
export function isIapLaunched(env: PurchaseEnv): boolean {
  return env.enabled?.trim() === "1";
}

export function resolvePurchaseConfig(env: PurchaseEnv, platform: string): PurchaseConfig {
  if (!isIapLaunched(env)) return { enabled: false, apiKey: null };
  if (platform !== "ios" && platform !== "android") return { enabled: false, apiKey: null };
  const key = platform === "ios" ? env.iosApiKey : env.androidApiKey;
  if (!isValidPublicApiKey(platform, key)) return { enabled: false, apiKey: null };
  return { enabled: true, apiKey: key!.trim() };
}

/**
 * ビルドに埋め込まれた環境変数。
 * ★process.env.EXPO_PUBLIC_xxx はこの書き方（ドット参照のまま）でないと Expo がビルド時に埋め込まない。
 */
export function readPurchaseEnv(): PurchaseEnv {
  return {
    enabled: process.env.EXPO_PUBLIC_IAP_ENABLED,
    iosApiKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
    androidApiKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
  };
}
