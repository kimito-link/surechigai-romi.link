/**
 * Clerk hooks → AuthContext（clerk-root-provider chunk 内でのみ import される）。
 */
import * as Auth from "@/lib/_core/auth";
import { USER_INFO_KEY } from "@/constants/oauth";
import { isSilentOAuthNoop } from "@/lib/auth/oauth-result";
import { buildNativeOAuthRedirectUrl } from "@/lib/auth/native-redirect";
import { getApiBaseUrl } from "@/lib/api/config";
import { clearAllTokenData } from "@/lib/token-manager";
import { buildSignInAutoXHref, buildSignInSwitchHref } from "@/lib/clerk-route";
import { stripTabsGroupPrefix } from "@/lib/navigation/normalize-return-url";
import {
  AuthContextProvider,
  type AuthState,
  type LoginOutcome,
  type NativeOAuthCallbackOutcome,
} from "@/lib/auth-context";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useUser,
  useAuth as useClerkAuth,
  useOAuth,
  useClerk,
} from "@clerk/expo";
// @clerk/expo の useSignIn は Signal API（create が { error } を返す）になった。
// ticket をセッションにするには、従来の SignInResource.create と setActive が要る。
// ★@clerk/react/legacy から直接 import しないこと（build 549 の 2.1(a) 却下の真因）。
//   Metro は ESM の import に "import" 条件を使うので legacy.mjs（ESM 版）が選ばれ、
//   @clerk/expo が require する CJS 版の @clerk/react と別の React context になる。
//   ESM 版の useSignIn は ClerkProvider を見つけられず、起動直後に例外を投げて
//   ErrorBoundary の「エラーが発生しました」が出る。@clerk/expo/legacy は CJS で
//   require するので、ClerkProvider と同じ context を使う。
import { useSignIn } from "@clerk/expo/legacy";
import { openKimitoAuthSession } from "@/lib/auth/open-kimito-auth-session";
import {
  signInMismatchReason,
  decideNativeOAuthCallbackAction,
  isNativeLoginInFlight,
  markNativeLoginFinished,
  markNativeLoginStarted,
  parseNativeOAuthCallbackParams,
} from "@/lib/auth/native-oauth-callback";
import {
  clearPendingNativeOAuth,
  readPendingNativeOAuth,
  attachSignInIdToPendingNativeOAuth,
  savePendingNativeOAuth,
} from "@/lib/auth/native-oauth-pending-store";
import { hasClerkSessionHint } from "@/lib/clerk-public-routes";
import { rememberNativeSession } from "@/lib/auth/native-session-hint";
import { authReadyTimeoutMs } from "@/lib/auth/auth-ready-policy";
import { asyncStoragePersister } from "@/lib/query-persister";
import { readKimitoFollowers } from "@/lib/kimito-followers";
import { parseTicketFromCallback } from "@/shared/kimito-native-auth";
import {
  REVIEW_DEMO_LOGIN_METHOD,
  REVIEW_DEMO_LOGIN_PATH,
  normalizeReviewDemoInput,
  reviewDemoErrorMessage,
  type ReviewDemoLoginResponse,
} from "@/shared/review-demo";

export function resolveReturnUrl(returnUrl?: string): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  if (typeof returnUrl !== "string" || !returnUrl) {
    return undefined;
  }
  const origin = window.location.origin;
  const normalized = stripTabsGroupPrefix(returnUrl);
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  const withLeadingSlash = normalized.startsWith("/")
    ? normalized
    : `/${normalized}`;
  return `${origin}${withLeadingSlash}`;
}

export function resolveReturnPath(returnUrl?: string): string {
  if (typeof window === "undefined") return "/";
  if (typeof returnUrl !== "string" || !returnUrl) return "/";

  const normalized = stripTabsGroupPrefix(returnUrl);
  if (/^https?:\/\//i.test(normalized)) {
    try {
      const url = new URL(normalized);
      if (url.origin !== window.location.origin) return "/";
      return `${url.pathname}${url.search}${url.hash}` || "/";
    } catch {
      return "/";
    }
  }
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

/**
 * login() が Web で飛ばす sign-in URL を決める。
 *
 * 通常ログインは `auto=x`（1タップ導線）、**アカウント切り替えのときは付けない**。
 * `auto=x` が付いていると AutoAdvanceToX が X ボタンを自動クリックし、X 側の
 * ブラウザセッションが生きていれば認可画面が素通りして**同じアカウントで即座に戻る**。
 * 切り替えたい人にとっては介入する猶予すら無くなるので有害（＝症状の増幅器）。
 *
 * 純関数として export しているのはテストのため（resolveReturnUrl / resolveReturnPath と同じ流儀）。
 */
export function resolveSignInHrefForLogin(
  returnPath: string,
  forceSwitch: boolean,
): string {
  return forceSwitch
    ? buildSignInSwitchHref(returnPath)
    : buildSignInAutoXHref(returnPath);
}

function firstString(...values: any[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

function firstNumber(...values: any[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (
      typeof value === "string" &&
      value.trim() &&
      Number.isFinite(Number(value))
    ) {
      return Number(value);
    }
  }
  return undefined;
}

async function waitForClerkReady(
  clerk: any,
  timeoutMs = 5000,
): Promise<boolean> {
  if (!clerk) return false;
  if (clerk.loaded) return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 100));
    if (clerk.loaded) return true;
  }
  return !!clerk.loaded;
}

function getStoredUserSnapshot(): Partial<Auth.User> | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(USER_INFO_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function buildUserFromClerk(clerkUser: any): Auth.User | null {
  if (!clerkUser) return null;
  const storedUser = getStoredUserSnapshot();
  // X 連携だけを探す。`?? externalAccounts[0]` で1つ目に falls back すると、
  // Sign in with Apple を主導線にした(2026-08-05)以降に現実に存在する
  // 「Apple/Google だけのユーザー」の Apple アカウントを X として掴んでしまい、
  // Apple の非公開リレー名が @ハンドルとして画面に出る。他プロバイダには倒さない。
  // 壊れた連携(verification が verified 以外)も採用しない。
  const externalAccount = clerkUser.externalAccounts?.find?.((account: any) => {
    const p = String(account?.provider ?? "").toLowerCase();
    const isX =
      p === "x" ||
      p === "twitter" ||
      p === "oauth_x" ||
      p === "oauth_twitter" ||
      p.endsWith("_x") ||
      p.endsWith("_twitter");
    if (!isX) return false;
    const status = account?.verification?.status;
    return !status || status === "verified";
  });
  const publicMetadata = clerkUser.publicMetadata ?? {};
  const unsafeMetadata = clerkUser.unsafeMetadata ?? {};
  const externalPublicMetadata = externalAccount?.publicMetadata ?? {};

  const username = firstString(
    externalAccount?.username,
    externalAccount?.handle,
    externalAccount?.screenName,
    clerkUser.username,
    publicMetadata.username,
    unsafeMetadata.username,
    storedUser?.username,
  );
  const profileImage = firstString(
    clerkUser.imageUrl,
    externalAccount?.imageUrl,
    externalAccount?.picture,
    publicMetadata.profileImage,
    unsafeMetadata.profileImage,
    storedUser?.profileImage,
  );
  // ★フォロワー数の出どころは本家 kimito.link が共通アカウントに毎日残す値（followersBaseline）。
  //   ここで X を読み直さない（lib/kimito-followers.ts。正本は本家 shared/kimito-hub/）。
  //   以前は本家が書いていない名前（followersCount / followers）だけを読んでいた（本家の値がヘッダーとマイページに届かない）。
  const followersCount = firstNumber(
    readKimitoFollowers(publicMetadata)?.count,
    publicMetadata.followersCount,
    publicMetadata.followers,
    unsafeMetadata.followersCount,
    unsafeMetadata.followers,
    externalPublicMetadata.followersCount,
    externalPublicMetadata.followers,
    externalAccount?.followersCount,
    storedUser?.followersCount,
  );
  const twitterId = firstString(
    externalAccount?.providerUserId,
    externalAccount?.externalId,
    externalAccount?.id,
    publicMetadata.twitterId,
    unsafeMetadata.twitterId,
    storedUser?.twitterId,
  );

  return {
    id: 0,
    openId: `clerk:${clerkUser.id}`,
    name: clerkUser.fullName || username || storedUser?.name || null,
    email: clerkUser.primaryEmailAddress?.emailAddress || null,
    loginMethod: "twitter",
    lastSignedIn: new Date(),
    username,
    profileImage,
    followersCount,
    twitterId,
  };
}

/**
 * ログアウト・アカウント切り替えのとき、前の人の React Query キャッシュを端末の保存からも消す（2026-12-23）。
 * メモリ上のキャッシュは lib/query-cache-owner-guard.tsx が持ち主の変化を見て捨てる。
 */
async function removePersistedQueryCache(): Promise<void> {
  try {
    await asyncStoragePersister.removeClient();
  } catch (err) {
    console.warn("[Auth] query cache remove failed:", err);
  }
}

export function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { user: clerkUser, isLoaded: clerkIsLoaded } = useUser();
  const { signOut, getToken } = useClerkAuth();
  const { startOAuthFlow } = useOAuth({ strategy: "oauth_x" });
  // Guideline 4.8 対応。Clerk 側で oauth_apple は有効化済み（2026-07-31 確認）。
  // useOAuth は既に import 済みなのでモジュールの依存関係は増えない。
  const { startOAuthFlow: startAppleOAuthFlow } = useOAuth({ strategy: "oauth_apple" });
  const { signIn, setActive: setActiveFromSignIn, isLoaded: signInLoaded } = useSignIn();
  const clerk = useClerk();

  // App Review 用デモのセッション（Clerk を通さない。server/review-demo-login.ts）。
  // トークンは Auth.setSessionToken（SecureStore）に置き、tRPC は Clerk のトークンが無いとき
  // それを Bearer に使う（lib/auth-token.ts）。ユーザー情報は Auth.setUserInfo に loginMethod 付きで残し、
  // 次の起動で戻す。Web には入口が無いので読まない。
  const [demoUser, setDemoUser] = useState<Auth.User | null>(null);
  const [demoChecked, setDemoChecked] = useState(Platform.OS === "web");
  useEffect(() => {
    if (Platform.OS === "web") return;
    let alive = true;
    (async () => {
      try {
        const [info, token] = await Promise.all([Auth.getUserInfo(), Auth.getSessionToken()]);
        if (alive && token && info?.loginMethod === REVIEW_DEMO_LOGIN_METHOD) setDemoUser(info);
      } catch (err) {
        console.warn("[Auth] review demo restore failed:", err);
      } finally {
        if (alive) setDemoChecked(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(
    async (
      returnUrl?: string,
      forceSwitch = false,
      provider: "x" | "apple" | "kimito" = "x",
    ): Promise<LoginOutcome> => {
      try {
        const safeReturnUrl =
          typeof returnUrl === "string" ? returnUrl : undefined;
        if (safeReturnUrl) {
          if (Platform.OS === "web" && typeof window !== "undefined") {
            localStorage.setItem("auth_return_url", safeReturnUrl);
          } else {
            await AsyncStorage.setItem("auth_return_url", safeReturnUrl);
          }
        }

        if (forceSwitch) {
          try {
            await signOut();
            await Auth.removeSessionToken();
            await Auth.clearUserInfo();
            await clearAllTokenData();
            await removePersistedQueryCache();
          } catch (signOutErr) {
            console.warn(
              "[Auth] signOut before account switch failed:",
              signOutErr,
            );
          }
        }

        if (Platform.OS === "web" && typeof window !== "undefined") {
          const origin = window.location.origin;
          const redirectComplete = resolveReturnUrl(safeReturnUrl) ?? origin;
          const ready = await waitForClerkReady(clerk);
          if (!ready) {
            window.alert(
              "認証システムの準備中です。数秒おいてもう一度お試しください。",
            );
            return "not-ready";
          }
          // forceSwitch のときはこのガードを通さない。
          // 直前の signOut() 後に clerk.user の null 化が遅れることがあり、掛かると
          // 「別のアカウントに切り替える」を押したのに**元の画面へ戻るだけ**になる。
          // 切り替え時は必ず sign-in まで進める（未ログイン前提の画面なので fail-open で安全）。
          if (!forceSwitch && clerk.user) {
            window.location.href = redirectComplete;
            return "redirected";
          }
          window.location.href = resolveSignInHrefForLogin(
            resolveReturnPath(safeReturnUrl),
            forceSwitch,
          );
          return "redirected";
        }

        /* ★ログインを始めた印と、この起動でログインが待っている印（2026-12-29 Android 1.0.6 の実機）。
           認可の画面を開いている間に Android がアプリを終了させると、戻りは届いても待っていた手続きが消える。
           戻り先の画面（app/oauth-native-callback.tsx）は、印と Clerk の sign-in を照合してから続きをする。
           印は、ログインできたとき・戻り先の画面が片づけたときに消す（それ以外は 15 分で使われなくなる）。 */
        markNativeLoginStarted();
        await savePendingNativeOAuth(
          provider === "kimito" ? "kimito" : provider === "apple" ? "oauth_apple" : "oauth_x",
        );
        // 手続きが作った sign-in の id を印に足す（起動しなおしのあと、同じ手続きかの照合に使う）
        const signInIdBefore = clerk.client?.signIn?.id ?? null;
        const stopWatchingSignIn =
          provider === "kimito"
            ? () => {}
            : clerk.addListener(({ client }) => {
                const id = client?.signIn?.id;
                if (id && id !== signInIdBefore) void attachSignInIdToPendingNativeOAuth(id);
              });
        try {
        if (provider === "kimito") {
          /* 外部ブラウザではなく認証セッション。閉じた・失敗したときは outcome を返す（2026-12-26）。
             通ったときだけ ticket を Clerk のセッションにする。URL は ticket を含むのでログに出さない。 */
          const sessionResult = await openKimitoAuthSession();
          if (sessionResult.type !== "success") return "cancelled";
          const ticket = parseTicketFromCallback(sessionResult.url);
          if (!ticket) return "error";
          if (!signInLoaded || !signIn || !setActiveFromSignIn) {
            return "not-ready";
          }
          const attempt = await signIn.create({ strategy: "ticket", ticket });
          if (attempt.status === "complete" && attempt.createdSessionId) {
            await setActiveFromSignIn({ session: attempt.createdSessionId });
            const token = await getToken();
            if (token) {
              try {
                await fetch(`${getApiBaseUrl()}/api/auth/sync`, {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                  },
                });
              } catch (syncErr) {
                console.warn("[Auth] Backend sync failed:", syncErr);
              }
            }
            await clearPendingNativeOAuth();
            return "signed-in";
          }
          return "error";
        }

        /* ★ネイティブの戻り先はカスタムスキームでなければならない（build 533 却下の真因）。
           以前はここが `${getApiBaseUrl()}/oauth/twitter-callback` で、ネイティブでは
           https://surechigai.kimito.link/... が渡っていた。
           iOS の ASWebAuthenticationSession は callbackURLScheme にカスタムスキームしか
           一致させないため、★ブラウザが開いたまま戻らない。
           審査員が閉じると createdSessionId:"" になり、下の isSilentOAuthNoop が
           捕まえる／cancelled になる。
           理由と出典は lib/auth/native-redirect.ts に書いた。 */
        const redirectUrl = buildNativeOAuthRedirectUrl();
        const runOAuth = provider === "apple" ? startAppleOAuthFlow : startOAuthFlow;
        const result = await runOAuth({ redirectUrl });

        /* ★2026-08-22 iOS build 521 却下（520と同じ "Buttons were unresponsive"）の真因。
           @clerk/expo の startOAuthFlow は、Clerk がまだ読み込めていないと
           **例外を投げずに** `createdSessionId: ""` を返して終わる。
           ここで握り潰さず "not-ready" を返し、ログイン画面の案内へ渡す。
           ★ボタンを disabled にする方向では直さない（押せない方が却下より悪い）。 */
        if (isSilentOAuthNoop(result)) {
          return "not-ready";
        }

        // 認可シートを ✕ で閉じた（cancelled / dismiss）
        const sessionType =
          result &&
          typeof result === "object" &&
          "authSessionResult" in result &&
          result.authSessionResult &&
          typeof result.authSessionResult === "object" &&
          "type" in result.authSessionResult
            ? String((result.authSessionResult as { type?: string }).type)
            : null;
        if (sessionType && sessionType !== "success") {
          return "cancelled";
        }

        if (result.createdSessionId && result.setActive) {
          await result.setActive({ session: result.createdSessionId });
          const token = await getToken();
          if (token) {
            try {
              await fetch(`${getApiBaseUrl()}/api/auth/sync`, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
              });
            } catch (syncErr) {
              console.warn("[Auth] Backend sync failed:", syncErr);
            }
          }
          await clearPendingNativeOAuth();
          return "signed-in";
        }

        // セッション無し・setActive あり = シートは開いたが完了しなかった（利用者が閉じた）
        if (typeof result.setActive === "function") {
          return "cancelled";
        }
        return "error";
        } finally {
          stopWatchingSignIn();
          markNativeLoginFinished();
        }
      } catch (err: unknown) {
        console.error("[Auth] OAuth login error:", err);
        if (Platform.OS === "web") {
          const message =
            err instanceof Error ? err.message : "ログイン処理に失敗しました";
          window.alert(message);
        }
        // ネイティブは Alert を出さない。ログイン画面の案内パネルが次の一手を出す（2026-12-26）。
        return "error";
      }
    },
    [startOAuthFlow, startAppleOAuthFlow, getToken, signOut, clerk, signIn, setActiveFromSignIn, signInLoaded],
  );

  /**
   * アプリへの戻り（surechigai://oauth-native-callback）を受けた画面が呼ぶ（2026-12-29 Android 1.0.6 の実機）。
   * この起動のなかでログインが待っていれば "wait"（その手続きが続きをする）。
   * 起動しなおしのあとは、ログインを始めた印と Clerk の sign-in を照合してから、Clerk 自身の照合
   * （signIn.reload({ rotatingTokenNonce })）で続ける。照合できないときは続けず "retry"（案内を出す）。
   * nonce・ticket はログに出さない。
   */
  const completeNativeOAuthCallback = useCallback(
    async (params: Record<string, string | string[] | undefined>): Promise<NativeOAuthCallbackOutcome> => {
      if (Platform.OS === "web") return "retry";
      const pending = await readPendingNativeOAuth();
      const action = decideNativeOAuthCallbackAction({
        callback: parseNativeOAuthCallbackParams(params),
        pending,
        now: Date.now(),
        loginInFlight: isNativeLoginInFlight(),
        isAuthenticated: clerkIsLoaded && !!clerkUser,
      });
      if (action.kind === "wait") return "wait";
      if (action.kind === "done") {
        await clearPendingNativeOAuth();
        return "signed-in";
      }
      if (action.kind === "retry") {
        console.warn("[Auth] native callback: cannot continue login:", action.reason);
        await clearPendingNativeOAuth();
        return "retry";
      }
      // @clerk の import は増やさない（Clerk の版が2つになると起動直後に落ちた実績がある。clerk-single-package-instance.test.ts）。sign-up は clerk.client から取る。
      const signUp = clerk.client?.signUp;
      if (!signInLoaded || !signIn || !signUp || !setActiveFromSignIn) {
        return "not-ready";
      }
      const mismatch = pending
        ? signInMismatchReason(signIn, pending, action.strategy, Date.now())
        : "no-mark";
      if (mismatch) {
        console.warn("[Auth] native callback: sign-in does not match the started login:", mismatch);
        await clearPendingNativeOAuth();
        return "retry";
      }
      markNativeLoginStarted();
      try {
        const reloaded = await signIn.reload({ rotatingTokenNonce: action.rotatingTokenNonce });
        let sessionId = "";
        if (reloaded.status === "complete") {
          sessionId = reloaded.createdSessionId ?? "";
        } else if (reloaded.firstFactorVerification?.status === "transferable") {
          const created = await signUp.create({ transfer: true });
          sessionId = created.createdSessionId ?? "";
        }
        if (!sessionId) {
          console.warn("[Auth] native callback: no session after reload:", reloaded.status);
          return "retry";
        }
        await setActiveFromSignIn({ session: sessionId });
        const token = await getToken();
        if (token) {
          try {
            await fetch(`${getApiBaseUrl()}/api/auth/sync`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
            });
          } catch (syncErr) {
            console.warn("[Auth] Backend sync failed:", syncErr);
          }
        }
        console.log("[Auth] native callback: login continued after app restart");
        return "signed-in";
      } catch (err) {
        console.warn("[Auth] native callback: continue failed:", err instanceof Error ? err.message : "unknown");
        return "retry";
      } finally {
        markNativeLoginFinished();
        await clearPendingNativeOAuth();
      }
    },
    [clerkIsLoaded, clerkUser, signIn, signInLoaded, setActiveFromSignIn, getToken, clerk],
  );

  const logout = useCallback(async () => {
    try {
      await signOut();
    } catch (err) {
      console.error("[Auth] Clerk signOut error:", err);
    } finally {
      setDemoUser(null);
      rememberNativeSession(false);
      await Auth.removeSessionToken();
      await Auth.clearUserInfo();
      await clearAllTokenData();
      await removePersistedQueryCache();
    }
  }, [signOut]);

  const clerkSignedIn = clerkIsLoaded && !!clerkUser;

  // 本当のログイン（X / Apple / kimito）が済んだら、審査用デモのセッションは捨てる（2人分を混ぜない）
  useEffect(() => {
    if (!clerkSignedIn || !demoUser) return;
    setDemoUser(null);
    void Auth.removeSessionToken();
  }, [clerkSignedIn, demoUser]);

  const user = useMemo(() => {
    if (!clerkIsLoaded) return null;
    if (clerkUser) return buildUserFromClerk(clerkUser);
    return demoUser;
  }, [clerkUser, clerkIsLoaded, demoUser]);

  const isAuthenticated = clerkSignedIn || (clerkIsLoaded && !!demoUser);

  useEffect(() => {
    if (Platform.OS === "web" && isAuthenticated) {
      getToken().then((token) => {
        if (!token) return;
        fetch(`${getApiBaseUrl()}/api/auth/sync`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }).catch((err) => {
          console.warn("[Auth] Web backend sync failed:", err);
        });
      });
    }
    // multi-session: 別Xアカウントへ切り替えるとアクティブユーザーが変わる。isAuthenticated は
    // true のままなので clerkUser?.id（文字列）を依存に入れて、切替後に DB 同期を再走させる。
    // オブジェクト（clerkUser）を入れると毎レンダー再発火するため id だけにする（設計 B-5）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, getToken, clerkUser?.id]);

  // App Review 用デモアカウント（ID＋パスワード）。サーバーが照合してアプリのセッションを返す。
  // Clerk の ticket は使わない（共有の Clerk で識別子が全部無効なため通らない。2026-12-25）。
  // セッションはログに出さない。失敗は画面に出す文言を Error にして投げる。
  const loginWithReviewDemo = useCallback(
    async (loginId: string, password: string) => {
      const input = normalizeReviewDemoInput({ loginId, password });
      if (!input) throw new Error(reviewDemoErrorMessage("invalid_request"));
      let data: ReviewDemoLoginResponse | null = null;
      try {
        const res = await fetch(`${getApiBaseUrl()}${REVIEW_DEMO_LOGIN_PATH}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        data = (await res.json().catch(() => null)) as ReviewDemoLoginResponse | null;
      } catch {
        throw new Error(reviewDemoErrorMessage("network"));
      }
      if (!data || !data.ok) {
        throw new Error(reviewDemoErrorMessage(data && !data.ok ? data.error : "unavailable"));
      }
      if (typeof data.session !== "string" || !data.session || !data.user) {
        throw new Error(reviewDemoErrorMessage("unavailable"));
      }
      // 前の人の情報を残さない（アカウント切り替えと同じ扱い）
      await Auth.clearUserInfo();
      await clearAllTokenData();
      await removePersistedQueryCache();
      const demo: Auth.User = {
        id: data.user.id,
        openId: data.user.openId,
        name: data.user.name,
        email: null,
        loginMethod: REVIEW_DEMO_LOGIN_METHOD,
        lastSignedIn: new Date(),
      };
      await Auth.setSessionToken(data.session);
      await Auth.setUserInfo(demo);
      rememberNativeSession(true);
      setDemoUser(demo);
    },
    [],
  );

  const [authReadyTimeout, setAuthReadyTimeout] = useState(false);
  useEffect(() => {
    if (clerkIsLoaded) return;
    // ★ログイン済みの印がある人は、Clerk の確認が終わるまで長めに待つ（2026-12-23）。
    //   1秒で切ると、ログイン済みなのにゲスト向けの「はじめる」が出る（iPhone 1.0.3 の実損）。
    //   印が無いアプリ（印を持たない版から上げた直後の初回起動など）は4秒、Web は1秒（lib/auth/auth-ready-policy.ts）。
    const t = setTimeout(
      () => setAuthReadyTimeout(true),
      authReadyTimeoutMs({ platformOs: Platform.OS, hasSessionHint: hasClerkSessionHint() }),
    );
    return () => clearTimeout(t);
  }, [clerkIsLoaded]);

  // Clerk の確認が終わったら、結果をアプリの印に残す（次の起動の待ち方を決める）。
  useEffect(() => {
    if (!clerkIsLoaded) return;
    rememberNativeSession(isAuthenticated);
  }, [clerkIsLoaded, isAuthenticated]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading: !clerkIsLoaded,
      error: null,
      isAuthenticated,
      isAuthReady: clerkIsLoaded && demoChecked,
      isAuthReadyForUI: (clerkIsLoaded && demoChecked) || authReadyTimeout,
      refresh: async () => {},
      logout,
      login,
      loginWithReviewDemo,
      completeNativeOAuthCallback,
    }),
    [user, clerkIsLoaded, demoChecked, isAuthenticated, authReadyTimeout, logout, login, loginWithReviewDemo, completeNativeOAuthCallback],
  );

  return <AuthContextProvider value={value}>{children}</AuthContextProvider>;
}
