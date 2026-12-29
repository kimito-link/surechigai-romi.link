/**
 * ブラウザの User-Agent。Web の書き出し（SSR）と最初の描画（hydration）では "" を返し、
 * hydration のあとで本当の値に描き直す（hooks/use-window-dimensions.ts と同じ直し方）。
 *
 * ★2026-12-29: スマホのブラウザで未ログインのマイページを開くと #418（文字の食い違い）が出ていた。
 *   「kimito.link のほかのアプリ」が描画中に navigator.userAgent で iPhone / Android のストアの
 *   ボタンを選んでいて、書き出し時（navigator が無い＝PC と同じ両方のボタン）と食い違っていた。
 */
import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
const getSnapshot = () => (typeof navigator === "undefined" ? "" : navigator.userAgent ?? "");
const getServerSnapshot = () => "";

export function useUserAgent(): string {
  return useSyncExternalStore(noopSubscribe, getSnapshot, getServerSnapshot);
}
