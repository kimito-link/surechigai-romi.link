/**
 * 地図タイルが取れなかったときの読み直し（2026-12-25 りんくさんの iPhone で、みんなの居場所の地図に四角い空白が何か所も出た）。
 *
 * - 画面の地図は自分の API（/api/tile）からタイルを1枚ずつ読む。取得元（MapTiler・OSM）が遅い・断るとそのタイルは 502 になり、
 *   以前は読み直さなかったので、空白のまま残っていた。
 * - 失敗したタイルだけ、間をあけて読み直す。URL に `r=<回数>` を付けて、失敗の応答や端末のキャッシュに当たらないようにする。
 */
export const TILE_RETRY_DELAYS_MS = [1200, 3500, 9000] as const;

/** n 回目の読み直しの URL（n=0 は元の URL のまま） */
export function tileRetryUrl(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  return `${url}${url.includes("?") ? "&" : "?"}r=${attempt}`;
}

/** n 回失敗したあと、次に読み直すまでの待ち時間。もう読み直さないなら null */
export function nextTileRetryDelay(failures: number): number | null {
  return failures >= 1 && failures <= TILE_RETRY_DELAYS_MS.length ? TILE_RETRY_DELAYS_MS[failures - 1] : null;
}
