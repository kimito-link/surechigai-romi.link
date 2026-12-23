/**
 * ネイティブ（iOS / Android）の「たぶんログイン済み」の印。
 *
 * ★2026-12-23 全アプリ点検で発見（iPhone 1.0.3 で「ログイン済みなのに はじめる」）:
 *   ログイン済みの印（hasClerkSessionHint）は Web の cookie / localStorage しか見ておらず、
 *   アプリでは常に「印なし」だった。そのため
 *   - ホームは Clerk の読み込みが1秒で終わらないとゲスト画面（はじめる）を出していた
 *   - 認証の待ち時間（authReadyTimeout）も印なし扱いの1秒で切れていた
 *   アプリの画面なのに、ログインの確認だけが Web 用の作りになっていたのが原因。
 *
 * ★作り: Clerk の読み込みが終わってログイン状態が確定したら、その結果を端末の SecureStore に
 *   1文字だけ残す（"1" か、消す）。次の起動ではそれを同期で読み、Web の cookie と同じ役をさせる。
 *   セッションそのもの（トークン）はここに置かない。正本は Clerk。印は「待つか、すぐゲストを出すか」を決めるだけ。
 * ★起動時に clerk-public-routes へ読み手を登録するので、hasClerkSessionHint() を呼ぶ全画面が
 *   アプリでもそのまま正しく動く（画面ごとの継ぎ足しはしない）。
 */
import { Platform } from "react-native";
import { registerNativeSessionHintReader } from "@/lib/clerk-public-routes";

const HINT_KEY = "romi_session_hint";

type SecureStoreModule = typeof import("expo-secure-store");

/** アプリのときだけ読み込む（Web の束やテスト環境で native モジュールを起こさない）。 */
function secureStore(): SecureStoreModule | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-secure-store") as SecureStoreModule;
  } catch {
    return null;
  }
}

let cached: boolean | null = null;

export function readNativeSessionHint(): boolean {
  if (Platform.OS === "web") return false;
  if (cached !== null) return cached;
  try {
    cached = secureStore()?.getItem(HINT_KEY) === "1";
    return cached;
  } catch {
    // 読めなかったときは覚えない（一時的な失敗で「印なし」を固定しない）
    return false;
  }
}

/** Clerk の読み込みが終わった時点のログイン状態を覚える（ログアウトしたら消す）。 */
export function rememberNativeSession(signedIn: boolean): void {
  if (Platform.OS === "web") return;
  if (readNativeSessionHint() === signedIn) return;
  cached = signedIn;
  try {
    const store = secureStore();
    if (!store) return;
    if (signedIn) store.setItem(HINT_KEY, "1");
    else void store.deleteItemAsync(HINT_KEY).catch(() => undefined);
  } catch {
    // 書けなくても致命的ではない（次の起動で1秒待ちに戻るだけ）
  }
}

if (Platform.OS !== "web") registerNativeSessionHintReader(readNativeSessionHint);
