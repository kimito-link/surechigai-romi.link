/**
 * 親いっぱいに重ねる配置（オーバーレイ・背景・読み込み中の覆い）。
 *
 * ★2026-12-21（Expo SDK 58 / React Native 0.88 へ更新）: `StyleSheet.absoluteFillObject` は
 *   React Native 本体から消えた（Web の react-native-web には残っている）。
 *   `...StyleSheet.absoluteFillObject` は消えても例外にならず `...undefined` ＝何も足さない、になるので、
 *   ネイティブだけ重ね表示が黙って崩れる（Web の画面確認では見つからない）。
 *   ここに1つだけ置き、どの版でも同じ値になるようにする。__tests__/no-absolute-fill-object.test.ts が再混入を止める。
 *   動員ちゃれんじ（doin-challenge.com #147）と同じ直し方。
 */
export const ABSOLUTE_FILL = {
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
} as const;
