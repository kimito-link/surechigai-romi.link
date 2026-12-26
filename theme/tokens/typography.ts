/**
 * 共通タイポグラフィトークン（フォントサイズ）
 *
 * TOKENS_INVENTORY 方針: meta=12, body=14, title=16 を定義し、
 * 各 feature は必要に応じて参照する。直書きの fontSize 数を減らす。
 * DESIGN.md の section / hero / maxHero と、layout.ts の fontSize 段を同じ値で揃える。
 */
export const typographyScale = {
  meta: 12,
  body: 14,
  title: 16,
  lg: 18,
  xl: 20,
  section: 20,
  screen: 24,
  hero: 30,
  maxHero: 36,
} as const;

export type TypographyScaleKey = keyof typeof typographyScale;
