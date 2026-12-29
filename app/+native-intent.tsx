/**
 * アプリ（iOS/Android）へ外から届いた URL を、Expo Router が画面を決める前に書き換える（Expo Router の決まりのファイル）。
 *
 * ★なぜ要るか（2026-12-29 Android 1.0.6 の実機・エミュレータの再現 scripts/android-oauth-callback-repro.sh の C）:
 *   X の認可画面を開いている間に Android がアプリを終了させ、そこへ戻り（surechigai://oauth-native-callback?…）が届くと、
 *   Android はアプリの画面を「最初に開いたときの URL」で作り直し、戻りの URL は後から別に渡す（onNewIntent）。
 *   Expo Router は Android では最初の URL しか見ないので、戻りが捨てられ、未ログインのトップ（や /sign-in）が出ていた。
 *   expo-linking の getLinkingURL() は後から渡された URL も覚えているので、最初の画面を決めるときにそれが戻りなら、戻り先の画面へ向ける。
 *   続けてよいかの照合は戻り先の画面（app/oauth-native-callback.tsx）がする。ここは向け先を変えるだけ。
 */
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import { isNativeOAuthCallbackUrl } from "@/lib/auth/native-oauth-callback";

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (!initial || Platform.OS !== "android") return path;
  try {
    const latest = Linking.getLinkingURL();
    if (isNativeOAuthCallbackUrl(latest) && latest !== path) {
      const url = new URL(latest);
      console.log("[Auth] native callback: picked up the return URL Android passed after restart");
      // Expo Router の決まりに合わせ、パスの形（/oauth-native-callback?…）で返す
      return `/${url.hostname}${url.search}`;
    }
  } catch {
    // 読めなければ、届いたままの URL で開く
  }
  return path;
}
