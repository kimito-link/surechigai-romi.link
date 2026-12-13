/**
 * lib/premium-catalog.ts
 *
 * 無料・プレミアムの「何ができるか」の表（純粋データ）。
 * 境界線の正本は docs/ENTITLEMENTS.md。ここはその表を画面向けに写したもの。
 * tRPC などの依存を持たせない（テストと Web/ネイティブの両方から読むため）。
 *
 * ★書いてよいのは「コードに実在する機能」だけ。準備中のものは shipped:false にし、
 *   画面では「準備中」の側に出す（不当表示を避ける）。
 */

export type PremiumFeatureKey =
  | "adFree"
  | "advancedStats"
  | "export"
  | "markerCustom";

export type PremiumFeature = { label: string; description: string; shipped: boolean };

export const PREMIUM_FEATURES: Record<PremiumFeatureKey, PremiumFeature> = {
  adFree: {
    label: "広告を表示しない",
    description: "協賛カード・お知らせカードが出なくなります。",
    shipped: true,
  },
  export: {
    label: "足あとの書き出し（GPX / GeoJSON）",
    description: "ブラウザ版のマイページから、全期間の足あとを地図アプリや GPS 機器で開ける形で持ち出せます。",
    // 2026-12-13: 全期間をページ分けで返す premium.exportTrailPage と、マイページの書き出し行
    // （components/mypage/trail-export-row.tsx）がそろったので提供済みにした。
    shipped: true,
  },
  advancedStats: {
    label: "詳しい記録の眺め",
    description: "移動の統計をより細かく見られます。",
    shipped: false,
  },
  markerCustom: {
    label: "足あとの印を選ぶ",
    description: "地図に落ちる印の見た目を変えられます。",
    shipped: false,
  },
};

/**
 * ずっと無料で使えるもの（docs/ENTITLEMENTS.md の「無料ログイン ○」の行）。
 * 鉄則「今無料で出しているものを、あとから有料に移さない」を画面で約束する一覧。
 */
export const FREE_FOREVER_FEATURES: readonly string[] = [
  "チェックインと、正確な場所の記録（回数の上限なし）",
  "地図で足あとをたどる",
  "すれ違い・図鑑・X へのシェア",
  "年間ふり返り",
  "自分の足あとの書き出し（JSON・全期間）",
];

/** 特典を「いま使える」と「準備中」に分ける。並びは PREMIUM_FEATURES の定義順 */
export function splitPremiumFeatures(
  features: Record<PremiumFeatureKey, PremiumFeature> = PREMIUM_FEATURES,
): {
  available: (PremiumFeature & { key: PremiumFeatureKey })[];
  upcoming: (PremiumFeature & { key: PremiumFeatureKey })[];
} {
  const all = (Object.keys(features) as PremiumFeatureKey[]).map((key) => ({ key, ...features[key] }));
  return {
    available: all.filter((f) => f.shipped),
    upcoming: all.filter((f) => !f.shipped),
  };
}
