/**
 * ポスト画面の日本地図（SVG）を枠に収める大きさ。
 * 画面の短辺を 2.2 倍すると東西と下が切れ、左上に断片だけ残る。
 */
export function fitJapanRadarMapSize(containerWidth: number, containerHeight: number): number {
  const w = Number.isFinite(containerWidth) ? containerWidth : 0;
  const h = Number.isFinite(containerHeight) ? containerHeight : 0;
  if (w <= 0 || h <= 0) return 0;
  return Math.floor(Math.min(w, h));
}
