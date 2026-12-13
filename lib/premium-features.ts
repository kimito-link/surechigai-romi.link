/**
 * lib/premium-features.ts
 *
 * プレミアム機能のクライアント側の単一正本。
 * 境界線の正本は docs/ENTITLEMENTS.md で、この表はそれを写したもの。
 *
 * 以前は docs/cost-and-ads-ltv-SPEC.md と docs/ENTITLEMENTS.md の両方が
 * このファイルを参照していたのに実体が無く、SPEC を信じた実装が空振りしていた。
 *
 * 責務はここに書いた3つだけ。含めないもの:
 * - 購入処理（RevenueCat の呼び出しは購入画面のローカル）
 * - サーバー側の判定（modules/encounter/db/premium-queries.ts の isUserPremium が正）
 * - 価格情報（ストアAPIから取得。ハードコードしない）
 */
import { Platform } from "react-native";
import { trpc } from "@/lib/trpc";
import { PREMIUM_FEATURES, type PremiumFeatureKey } from "@/lib/premium-catalog";

// 表そのものは lib/premium-catalog.ts（tRPC に依存しない純粋データ）。ここからも読めるよう再公開する
export {
  FREE_FOREVER_FEATURES,
  PREMIUM_FEATURES,
  splitPremiumFeatures,
  type PremiumFeature,
  type PremiumFeatureKey,
} from "@/lib/premium-catalog";

/**
 * プレミアムかどうか。
 *
 * **必ずフェイルクローズ**。読み込み中・エラー・未認証・tRPC未準備のいずれも false。
 * 「TrpcReady のデフォルトが true で未準備時に走ってしまう」地雷を踏んだ経緯があるため、
 * ここでは isSuccess を明示的に確認する。
 *
 * ★★ このフックは tRPC Provider の内側でしか呼べない。
 * ゲスト経路では Provider が defer されるため（guest-web-providers.tsx）、
 * その窓で呼ぶと "Unable to find tRPC Context" で画面全体が
 * ErrorBoundary に落ちる（2026-08-01 に /premium で実際に発生）。
 * `enabled: false` では防げない。呼び出し側で `useTrpcReady()` を見て、
 * false の間はこのフックを**呼ぶコンポーネントごとマウントしない**こと
 * （components/molecules/nav-live-prefecture-panel.tsx が参考実装）。
 */
export function useIsPremium(): { isPremium: boolean; isLoading: boolean } {
  // 機種を送る。iOS/Android ではストアのアプリ内課金で買った権利だけが効く（docs/ENTITLEMENTS.md）
  const query = trpc.premium.status.useQuery({ platform: currentPlatform() }, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  return {
    isPremium: query.isSuccess ? Boolean(query.data?.isPremium) : false,
    isLoading: query.isLoading,
  };
}

function currentPlatform(): "web" | "ios" | "android" {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
}

/**
 * 機能が使えるか。
 * 現状は isPremium の素通しだが、機能別の段階解放をやるときの差し込み口。
 */
export function canUseFeature(
  feature: PremiumFeatureKey,
  isPremium: boolean,
): boolean {
  if (!PREMIUM_FEATURES[feature].shipped) return false;
  return isPremium;
}
