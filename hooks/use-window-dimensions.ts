/**
 * 画面の幅・高さ。Web の静的書き出し（SSR）と最初の描画（hydration）で同じ値を返す。
 *
 * ★2026-12-29: Web の全ページで React の hydration エラー #418 が毎回出ていた。
 *   書き出し時（サーバー）は react-native-web の Dimensions が 0×0 を返すので、
 *   幅で切り替える所（PC の左サイドナビ・下タブの文字の大きさ など）が
 *   「書き出しの HTML＝幅 0 の形」「ブラウザの最初の描画＝本当の幅の形」で食い違っていた。
 *   1280 幅ではレイアウトごと作り直しになり、390 幅でも下タブの文字の大きさが合わなかった。
 *
 *   useSyncExternalStore の getServerSnapshot は、サーバーの描画と hydration の両方で使われ、
 *   hydration が終わると React が getSnapshot（本当の幅）で描き直す。React の決まった直し方。
 *   iOS / Android は SSR が無いので react-native の useWindowDimensions をそのまま使う。
 *
 *   幅で形を変える画面は react-native の useWindowDimensions ではなくこれを使う
 *   （__tests__/hydration-safe-window-dimensions.test.ts が止める）。
 */
import { useSyncExternalStore } from "react";
import {
  Dimensions,
  Platform,
  useWindowDimensions as useRNWindowDimensions,
  type ScaledSize,
} from "react-native";

/** 書き出し時に react-native-web が返す値と同じ（書き出しの HTML を今と変えない） */
const SERVER_WINDOW: ScaledSize = Object.freeze({ width: 0, height: 0, scale: 1, fontScale: 1 });

let cached: ScaledSize | null = null;

function subscribe(onChange: () => void): () => void {
  const sub = Dimensions.addEventListener("change", () => {
    cached = null;
    onChange();
  });
  return () => sub.remove();
}

function getSnapshot(): ScaledSize {
  // useSyncExternalStore は同じ値なら同じ参照を返す必要がある（毎回新しい object だと無限に描き直す）
  const w = Dimensions.get("window");
  if (
    !cached ||
    cached.width !== w.width ||
    cached.height !== w.height ||
    cached.scale !== w.scale ||
    cached.fontScale !== w.fontScale
  ) {
    cached = { width: w.width, height: w.height, scale: w.scale, fontScale: w.fontScale };
  }
  return cached;
}

function getServerSnapshot(): ScaledSize {
  return SERVER_WINDOW;
}

function useWebWindowDimensions(): ScaledSize {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export const useWindowDimensions: () => ScaledSize =
  Platform.OS === "web" ? useWebWindowDimensions : useRNWindowDimensions;
