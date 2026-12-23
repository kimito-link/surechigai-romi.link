/**
 * lib/purchases/store.native.ts — iOS / Android のアプリ内課金（RevenueCat）。
 *
 * 公開する関数の形は store.ts（Web の空実装）とそろえる。
 *
 * ★権利を書くのはサーバー（api/revenuecat-webhook.ts）だけ。ここで購入が済んでも
 *   「ストアで払った」までで、アプリの表示はサーバーの premium.status を読み直して決める
 *   （クライアントの申告を信用しない。docs/monetization-DESIGN.md D-2）。
 * ★ユーザー ID は自前の users.id から作った "user_123" を使う（Clerk の ID は渡さない）。
 */
import { Platform } from "react-native";
import Purchases, { type PurchasesPackage } from "react-native-purchases";
import { PREMIUM_ENTITLEMENT_ID, readPurchaseEnv, resolvePurchaseConfig } from "./config";

export type MonthlyOffer = { priceString: string };

export type PurchaseOutcome = "purchased" | "cancelled";

let configuredFor: string | null = null;
let monthlyPackage: PurchasesPackage | null = null;

function config() {
  return resolvePurchaseConfig(readPurchaseEnv(), Platform.OS);
}

export function isNativePurchaseEnabled(): boolean {
  return config().enabled;
}

/** SDK の初期化。別のユーザーでログインし直したときは logIn で付け替える */
async function ensureConfigured(appUserId: string): Promise<void> {
  const cfg = config();
  if (!cfg.enabled || !cfg.apiKey) throw new Error("アプリ内課金は準備中です");
  if (!/^user_\d+$/.test(appUserId)) throw new Error("ユーザーを確かめられませんでした");
  if (configuredFor === null) {
    Purchases.configure({ apiKey: cfg.apiKey, appUserID: appUserId });
    configuredFor = appUserId;
    return;
  }
  if (configuredFor !== appUserId) {
    await Purchases.logIn(appUserId);
    configuredFor = appUserId;
    monthlyPackage = null;
  }
}

/** 月額プランと、ストアが返す表示価格（現地通貨・税込みの文字列）。商品が無ければ null */
export async function loadMonthlyOffer(appUserId: string): Promise<MonthlyOffer | null> {
  await ensureConfigured(appUserId);
  const offerings = await Purchases.getOfferings();
  const pkg = offerings.current?.monthly ?? offerings.current?.availablePackages[0] ?? null;
  monthlyPackage = pkg;
  return pkg ? { priceString: pkg.product.priceString } : null;
}

export async function purchaseMonthly(appUserId: string): Promise<PurchaseOutcome> {
  await ensureConfigured(appUserId);
  if (!monthlyPackage) await loadMonthlyOffer(appUserId);
  if (!monthlyPackage) throw new Error("プランを読み込めませんでした");
  try {
    await Purchases.purchasePackage(monthlyPackage);
    return "purchased";
  } catch (e) {
    if ((e as { userCancelled?: boolean } | null)?.userCancelled) return "cancelled";
    throw e;
  }
}

export async function restorePurchases(appUserId: string): Promise<boolean> {
  await ensureConfigured(appUserId);
  const info = await Purchases.restorePurchases();
  return Boolean(info.entitlements.active[PREMIUM_ENTITLEMENT_ID]);
}
