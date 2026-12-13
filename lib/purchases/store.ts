/**
 * lib/purchases/store.ts — Web 用の空実装。
 *
 * ネイティブは store.native.ts（react-native-purchases）を Metro が選ぶ。
 * Web にはアプリ内課金が無いので、ここは常に「使えない」を返す（Web で決済に誘導しない）。
 * 公開する関数の形は store.native.ts とそろえること（型はこのファイルから読まれる）。
 */

export type MonthlyOffer = { priceString: string };

export type PurchaseOutcome = "purchased" | "cancelled";

export function isNativePurchaseEnabled(): boolean {
  return false;
}

export async function loadMonthlyOffer(_appUserId: string): Promise<MonthlyOffer | null> {
  return null;
}

export async function purchaseMonthly(_appUserId: string): Promise<PurchaseOutcome> {
  throw new Error("アプリ内課金はアプリでだけ使えます");
}

/** 購入の復元。ストア側で権利が有効なら true */
export async function restorePurchases(_appUserId: string): Promise<boolean> {
  return false;
}
