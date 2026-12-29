/**
 * ネイティブで Clerk の準備ができる前に出すログインのボタン（ClerkMountFallback）に、
 * シートを閉じた・失敗したときの案内を足したもの。
 *
 * ★2026-12-28 #329: 準備中の画面のボタンは login() の結果を見ておらず、シートを閉じても何も出なかった
 *   （行き止まり）。押した結果は lib/auth/login-attempt.ts に1つだけ持ち、本物の画面（ClerkSignIn）と
 *   同じ案内を出す。シートを開いている間に本物の画面へ差し替わっても、案内は本物の画面に出る。
 * ★ClerkMountFallback 自体には import を足さない（そのファイルの注意書き: Metro のチャンク分割が変わる）。
 *   案内とログインの始め方は、ここから props で渡す。
 */
import { View } from "react-native";
import { ClerkMountFallback } from "@/components/auth/clerk-mount-fallback";
import { LoginRecoverPanel } from "@/components/organisms/login-recover-panel";
import { useAuth } from "@/hooks/use-auth";
import { clearLoginNotice, startLoginAttempt, useLoginAttempt } from "@/lib/auth/login-attempt";

export function NativeSignInFallbackWithNotice() {
  const { login } = useAuth();
  const { notice } = useLoginAttempt();
  const start = (provider: "x" | "apple" | "kimito") => void startLoginAttempt(login, provider);
  return (
    <View style={{ gap: 12, width: "100%" }}>
      {notice ? (
        <LoginRecoverPanel notice={notice} onStart={start} onClose={clearLoginNotice} />
      ) : null}
      <ClerkMountFallback mode="sign-in" onNativeLogin={(_url, _force, provider) => start(provider)} />
    </View>
  );
}
