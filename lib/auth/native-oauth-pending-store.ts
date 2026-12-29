/**
 * アプリのログインを始めた印（lib/auth/native-oauth-callback.ts）を端末に置く・読む・消す。
 * 起動しなおしのあとに戻ってきたとき、この端末で始めた手続きかを照合するために使う。
 * 失敗してもログインそのものは止めない（印が無ければ、戻ったときに「もう一度」の案内になるだけ）。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  PENDING_NATIVE_OAUTH_KEY,
  parsePendingNativeOAuth,
  serializePendingNativeOAuth,
  isUsableSignInId,
  type NativeOAuthStrategy,
  type PendingNativeOAuth,
} from "@/lib/auth/native-oauth-callback";

export async function savePendingNativeOAuth(strategy: NativeOAuthStrategy): Promise<void> {
  try {
    await AsyncStorage.setItem(
      PENDING_NATIVE_OAUTH_KEY,
      serializePendingNativeOAuth({ strategy, startedAt: Date.now() }),
    );
  } catch (err) {
    console.warn("[Auth] pending login mark failed:", err);
  }
}

/**
 * ログインの手続きが Clerk の sign-in を作ったら、その id を印に書き足す。
 * 起動しなおしのあとは、この id と端末の sign-in が同じときだけ続ける。
 */
export async function attachSignInIdToPendingNativeOAuth(signInId: string): Promise<void> {
  if (!isUsableSignInId(signInId)) return;
  try {
    const pending = parsePendingNativeOAuth(await AsyncStorage.getItem(PENDING_NATIVE_OAUTH_KEY));
    if (!pending || pending.strategy === "kimito" || pending.signInId === signInId) return;
    await AsyncStorage.setItem(
      PENDING_NATIVE_OAUTH_KEY,
      serializePendingNativeOAuth({ ...pending, signInId }),
    );
  } catch (err) {
    console.warn("[Auth] pending login mark update failed:", err);
  }
}

export async function readPendingNativeOAuth(): Promise<PendingNativeOAuth | null> {
  try {
    return parsePendingNativeOAuth(await AsyncStorage.getItem(PENDING_NATIVE_OAUTH_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingNativeOAuth(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_NATIVE_OAUTH_KEY);
  } catch {
    // 消せなくても期限切れで使われなくなる
  }
}
