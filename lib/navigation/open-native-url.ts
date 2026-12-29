/**
 * iOS / Android で URL を開く。
 *
 * ★2026-12-29: https は Linking.canOpenURL を通さずに開く。Android 11 以降は、
 *   その URL を受け持つアプリ（YouTube・X・kimito.link のアプリなど）が AndroidManifest の
 *   <queries> に無いと canOpenURL が false を返す。開ければ YouTube やブラウザで開けるのに、
 *   その false を見て「開けませんでした」と止めていた（moto g64y の 1.0.6 で、ライブ配信と
 *   kimito.link のプロフィールが開かなかった）。https はブラウザが必ず受けるので確かめる必要がない。
 *   それ以外のスキーム（tel: や独自スキーム）は従来どおり canOpenURL で確かめる。
 *   開けなかったときは Linking.openURL が投げるので、呼ぶ側の catch で false にする。
 */
import { Linking } from "react-native";

export async function openNativeUrl(url: string): Promise<boolean> {
  if (/^https:\/\//i.test(url)) {
    await Linking.openURL(url);
    return true;
  }
  if (!(await Linking.canOpenURL(url))) return false;
  await Linking.openURL(url);
  return true;
}
