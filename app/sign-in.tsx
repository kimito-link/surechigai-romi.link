/**
 * /sign-in — kimitolink-linktree のログイン画面と同一 UX。
 *
 * AuthPageShell（2カラム・遷移予告・困ったとき案内・アプリ内ブラウザ警告）+
 * Clerk 標準 `<SignIn />` + hash SSO コールバック時は AuthCallbackShell。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AddXAccountNotice } from "@/components/auth/add-x-account-notice";
import { AuthCallbackShell } from "@/components/auth/auth-callback-shell";
import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { ClerkMountFallback } from "@/components/auth/clerk-mount-fallback";
import { EulaConsentGate } from "@/components/auth/eula-consent-gate";
import { NativeSignInFallbackWithNotice } from "@/components/auth/native-sign-in-fallback-with-notice";
import { ReviewDemoLogin } from "@/components/auth/review-demo-login";
import { ClerkSignIn } from "@/components/organisms/clerk-sign-in";
import { useAuth } from "@/hooks/use-auth";
import { normalizePostAuthRedirect } from "@/lib/auth-redirect-path";
import { isClerkHashSsoCallback } from "@/lib/clerk-route";
import { navigateReplace } from "@/lib/navigation";
import { trackFunnel } from "@/lib/funnel-track";
import { rememberLpSource, takeLpSourceEntry } from "@/lib/funnel/lp-signin-source";

function resolveRedirectUrl(): string {
  if (Platform.OS !== "web" || typeof window === "undefined") return "/";
  const param = new URLSearchParams(window.location.search).get("redirect_url");
  return normalizePostAuthRedirect(param);
}

export default function SignInScreen() {
  const redirectUrl = useMemo(resolveRedirectUrl, []);
  const [isCallback, setIsCallback] = useState(() =>
    Platform.OS === "web" ? isClerkHashSsoCallback() : false,
  );
  // 立て直し案内の「デモアカウントでログイン」から ReviewDemoLogin を開く（カウンタで再オープン可）
  const [demoOpenRequest, setDemoOpenRequest] = useState(0);
  const { isAuthReady, isAuthenticated, user } = useAuth();
  const nativeParams = useLocalSearchParams<{ redirect_url?: string }>();

  // ★iOS/Android: ログインが終わったら元の画面へ戻す（2026-11-13 実機 554 で発覚）。
  //   ネイティブは認証シートが閉じたあと /sign-in に留まったままで、
  //   「アプリにアクセスを許可」しても次の画面に進まなかった（Web は Clerk が戻り先へ飛ばす）。
  //   開いた時点のユーザーを覚えておき、別のユーザーでログインし終えた瞬間に戻す。
  //   ログイン済みで開いた「アカウントを追加」のときは、同じユーザーのままなので動かない。
  const initialUserKey = useRef<string | null | undefined>(undefined);
  const userKey = isAuthReady ? (isAuthenticated ? (user?.openId ?? "signed-in") : null) : undefined;
  useEffect(() => {
    if (Platform.OS === "web" || userKey === undefined) return;
    if (initialUserKey.current === undefined) {
      initialUserKey.current = userKey;
      return;
    }
    if (userKey && userKey !== initialUserKey.current) {
      const raw = nativeParams.redirect_url;
      navigateReplace.withUrl(normalizePostAuthRedirect(Array.isArray(raw) ? raw[0] : raw));
    }
  }, [userKey, nativeParams.redirect_url]);

  // 説明ページ（/lp/simple/?from=line 等）から来た人の流入元を、ログイン完了まで運んで1回だけ数える。
  // 未ログインで開いたときだけ覚えるので、ログイン済みの「アカウントを追加」は数えない（Web のみ・Cookie なし）。
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || userKey === undefined) return;
    if (userKey === null) {
      rememberLpSource(new URLSearchParams(window.location.search).get("from"));
      return;
    }
    const entry = takeLpSourceEntry();
    if (entry) trackFunnel("lp_signin", entry);
  }, [userKey]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const sync = () => setIsCallback(isClerkHashSsoCallback());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  // ClerkRootProvider(=<ClerkProvider>) chunk 解決待ちの間に <SignIn /> を描画すると
  // 「SignIn can only be used within the <ClerkProvider />」でクラッシュし、
  // ErrorBoundary が "/" へ丸ごと押し戻す(2026-07-12 実測)。準備完了まではフォールバックのみ描画する。
  const signInBody = isAuthReady ? (
    Platform.OS === "web" ? (
      <ClerkSignIn redirectUrl={redirectUrl} />
    ) : (
      // App Review 用のデモログイン（2.1(a)）。ネイティブだけ。Web は Clerk 標準の <SignIn />
      <View style={{ gap: 12, width: "100%" }}>
        <ClerkSignIn
          redirectUrl={redirectUrl}
          onOpenDemo={() => setDemoOpenRequest((n) => n + 1)}
        />
        <ReviewDemoLogin openRequest={demoOpenRequest} />
      </View>
    )
  ) : Platform.OS === "web" ? (
    <ClerkMountFallback mode="sign-in" />
  ) : (
    // 準備中に押してシートを閉じた・失敗したときも案内を出す（#329）
    <NativeSignInFallbackWithNotice />
  );

  if (isCallback) {
    return <AuthCallbackShell>{signInBody}</AuthCallbackShell>;
  }

  return (
    <AuthPageShell variant="sign-in">
      {/* ログイン済みで /sign-in が開かれた＝「アカウントを追加」導線。X 側セッションが残ると
          同じ垢に戻るため、先にXを切り替える案内を <SignIn/> の上に出す（設計 A/C）。 */}
      {isAuthenticated ? <AddXAccountNotice /> : null}
      {/* App Store Guideline 1.2: ログイン・登録の前に利用規約（EULA）への同意を求める。
          同意するまでログインボタンは押せない。 */}
      <EulaConsentGate>{signInBody}</EulaConsentGate>
    </AuthPageShell>
  );
}
