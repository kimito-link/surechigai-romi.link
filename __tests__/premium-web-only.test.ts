/**
 * 課金の入口とプレミアムの効果の境界（docs/ENTITLEMENTS.md 鉄則）。
 * - 売るのはアプリ内課金だけ。アプリでは EXPO_PUBLIC_IAP_ENABLED=1 と公開キーがそろうまで課金画面を出さない
 * - アプリではストアで買った権利だけを効かせる（Web で買った効果をアプリで効かせない）
 * App Review 3.1.1 / 3.1.3(b)・PR #123 の審査条件・Play の規約に触れうるので、ソースで固定する。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeFunnelEvent } from "../modules/encounter/core/funnel";
import { isPremiumEffectiveOn, isStorePurchase } from "../modules/encounter/core/premium-entitlement";
import { isIapLaunched, isValidPublicApiKey, resolvePurchaseConfig } from "../lib/purchases/config";
import * as webStore from "../lib/purchases/store";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

const KEY_IOS = "appl_abcdefghijk";
const KEY_ANDROID = "goog_abcdefghijk";

describe("アプリの課金画面はアプリ内課金が有効なビルドだけ", () => {
  it("/premium はアプリ内課金が無効なアプリではマイページへ戻す", () => {
    expect(read("app/premium.tsx")).toContain('if (Platform.OS !== "web" && !isNativePurchaseEnabled()) {');
  });

  it("マイページのプレミアム行は Web か、アプリ内課金が有効なアプリだけ", () => {
    const src = read("components/mypage/mypage-screen-view.tsx");
    const i = src.indexOf("navigate.toPremium(");
    expect(i).toBeGreaterThan(0);
    expect(src.slice(Math.max(0, i - 400), i)).toContain('(Platform.OS === "web" || isNativePurchaseEnabled()) && (');
  });

  it("販売の印が無ければ、キーがあっても無効", () => {
    expect(resolvePurchaseConfig({ iosApiKey: KEY_IOS }, "ios")).toEqual({ enabled: false, apiKey: null });
    expect(resolvePurchaseConfig({ enabled: "0", iosApiKey: KEY_IOS }, "ios").enabled).toBe(false);
    expect(isIapLaunched({ enabled: "1" })).toBe(true);
    expect(isIapLaunched({ enabled: "true" })).toBe(false);
  });

  it("その機種の正しい公開キーがそろったときだけ有効", () => {
    expect(resolvePurchaseConfig({ enabled: "1", iosApiKey: KEY_IOS }, "ios")).toEqual({ enabled: true, apiKey: KEY_IOS });
    expect(resolvePurchaseConfig({ enabled: "1", androidApiKey: KEY_ANDROID }, "android")).toEqual({ enabled: true, apiKey: KEY_ANDROID });
    // 取り違え・秘密鍵・Web は無効
    expect(resolvePurchaseConfig({ enabled: "1", iosApiKey: KEY_ANDROID }, "ios").enabled).toBe(false);
    expect(resolvePurchaseConfig({ enabled: "1", iosApiKey: "sk_secretkey12345" }, "ios").enabled).toBe(false);
    expect(resolvePurchaseConfig({ enabled: "1", iosApiKey: KEY_IOS, androidApiKey: KEY_ANDROID }, "web").enabled).toBe(false);
    expect(isValidPublicApiKey("ios", "appl_")).toBe(false);
  });

  it("Web の購入処理は何もしない（Web で決済しない）", async () => {
    expect(webStore.isNativePurchaseEnabled()).toBe(false);
    await expect(webStore.loadMonthlyOffer("user_1")).resolves.toBeNull();
    await expect(webStore.restorePurchases("user_1")).resolves.toBe(false);
    await expect(webStore.purchaseMonthly("user_1")).rejects.toThrow();
  });

  it("Web の案内は販売の印で切り替え、Web に決済ボタンを置かない", () => {
    const src = read("app/premium.tsx");
    expect(src).toContain("isIapLaunched(readPurchaseEnv())");
    expect(src).toContain("お申し込みは iPhone / Android のアプリからお願いします。");
    expect(src).toContain("お申し込みの受付は、まだ始まっていません。");
    expect(src).not.toContain("PURCHASE_AVAILABLE");
  });
});

describe("アプリではストアで買った権利だけが効く", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const active = (platform: string) => ({
    status: "active",
    platform,
    currentPeriodEnd: new Date("2027-01-13T00:00:00Z"),
    willRenew: true,
  });

  it("ストアの購入を見分ける", () => {
    expect(isStorePurchase("app_store")).toBe(true);
    expect(isStorePurchase("play_store")).toBe(true);
    expect(isStorePurchase("stripe")).toBe(false);
    expect(isStorePurchase(null)).toBe(false);
  });

  it("Web ではどの購入でも効き、アプリではストアの購入だけ効く", () => {
    expect(isPremiumEffectiveOn(active("app_store") as never, "web", now)).toBe(true);
    expect(isPremiumEffectiveOn(active("stripe") as never, "web", now)).toBe(true);
    expect(isPremiumEffectiveOn(active("app_store") as never, "ios", now)).toBe(true);
    expect(isPremiumEffectiveOn(active("play_store") as never, "android", now)).toBe(true);
    expect(isPremiumEffectiveOn(active("stripe") as never, "ios", now)).toBe(false);
    // 機種を送らない古いクライアントはアプリ扱い
    expect(isPremiumEffectiveOn(active("stripe") as never, undefined, now)).toBe(false);
    expect(isPremiumEffectiveOn(null, "web", now)).toBe(false);
  });

  it("期限切れは効かない", () => {
    const expired = { status: "active", platform: "app_store", currentPeriodEnd: new Date("2026-12-01T00:00:00Z"), willRenew: false };
    expect(isPremiumEffectiveOn(expired as never, "ios", now)).toBe(false);
    expect(isPremiumEffectiveOn(expired as never, "web", now)).toBe(false);
  });

  it("広告の判定は機種を渡して isUserPremiumOn で決める", () => {
    expect(read("server/routers/ads.ts")).toContain("await isUserPremiumOn(db, ctx.user.id, input.platform)");
  });

  it("状態取得も機種を受け取って判定する", () => {
    const src = read("server/routers/premium.ts");
    expect(src).toContain("isPremiumEffectiveOn(");
    expect(src).toContain("rcAppUserId");
    expect(read("lib/premium-features.ts")).toContain("{ platform: currentPlatform() }");
  });

  it("ふり返り画面に課金の文言を入れない（iOS でも出すため）", () => {
    const src = read("app/review.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/プレミアム|サポーター|toPremium|有料|課金/);
  });
});

describe("北極星指標の計測", () => {
  it("map_share と share_view_u を数えられる", () => {
    expect(normalizeFunnelEvent({ step: "map_share", entry: "checkin" })).toEqual({ step: "map_share", entry: "checkin" });
    expect(normalizeFunnelEvent({ step: "map_share", entry: "mypage" })).toEqual({ step: "map_share", entry: "mypage" });
    expect(normalizeFunnelEvent({ step: "share_view_u" })).toEqual({ step: "share_view_u", entry: "none" });
  });
});
