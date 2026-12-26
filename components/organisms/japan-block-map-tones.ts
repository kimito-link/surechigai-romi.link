import { color, palette } from "@/theme/tokens";

/**
 * セルの塗り分け（凡例もここを使う。凡例とセルの色がずれないように）。
 * ★「いま記録中」は橙（現在地＝橙、DESIGN.md）。以前は「あなたの訪問」と同じ紺で見分けられなかった（2026-12-26）。
 * ★「これまでに誰か来た」は薄青。新潟県のページに人がいるのに図が白いままだった（2026-12-26 りんくさん）。
 */
export const PREF_CELL_TONES = {
  activeNow: { bg: color.accentOrange + "40", border: color.accentOrange },
  visited: { bg: color.accentIndigo + "44", border: color.accentIndigo },
  encountered: { bg: color.accentAlt + "44", border: color.accentAlt },
  visitedByAnyone: { bg: palette.kimitoBlueSoft, border: palette.kimitoBlue + "55" },
} as const;

export type PrefCellToneKey = keyof typeof PREF_CELL_TONES;
