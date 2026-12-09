/**
 * 画面が読む地図タイルの URL。端末は自分の API（api/tile.ts）だけを読み、取得元を直接読まない。
 * 理由と取得元の選び方は lib/map/tile-source.ts。
 */
import { getApiBaseUrl } from "@/lib/api/config";

export function tileUrl(z: number, x: number, y: number): string {
  return `${getApiBaseUrl()}/api/tile?z=${z}&x=${x}&y=${y}`;
}

/** 画面に出す出典（MapTiler を使うときは両方の表記が要る） */
export const TILE_ATTRIBUTION = "© MapTiler © OpenStreetMap contributors";
