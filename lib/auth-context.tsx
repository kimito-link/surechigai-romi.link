import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import { buildSignInAutoXHref } from "@/lib/clerk-route";
import { stripTabsGroupPrefix } from "@/lib/navigation/normalize-return-url";
import type { User as AuthUserType } from "@/lib/_core/auth";

export type AuthUser = AuthUserType;

/**
 * login() の結果。ネイティブで認可シートを閉じた・失敗したときに、画面の案内へ渡す。
 * （2026-12-26: 閉じたあとに何も出ないと行き止まりになるため、呼び出し側が outcome を画面に渡す）
 *
 * - "redirected" … Web。/sign-in などへ遷移した
 * - "signed-in"  … セッションを作れた
 * - "cancelled"  … 認可画面を利用者が閉じた（エラーではない）
 * - "not-ready"  … Clerk の読込前など、始められなかった
 * - "error"      … それ以外の失敗
 */
export type LoginOutcome =
  | "redirected"
  | "signed-in"
  | "cancelled"
  | "not-ready"
  | "error";

/**
 * アプリへの戻り（surechigai://oauth-native-callback）を受けた画面の結果（app/oauth-native-callback.tsx）。
 * - "signed-in" … ログインできている（続けられた、またはもうできていた）
 * - "wait"      … この起動のなかのログインの手続きが続きをする
 * - "not-ready" … Clerk の読込待ち。少しして呼び直す
 * - "retry"     … 安全に続けられない。もう一度ログインしてもらう
 */
export type NativeOAuthCallbackOutcome = "signed-in" | "wait" | "not-ready" | "retry";

export type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  error: null;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  isAuthReadyForUI: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  /**
   * provider 省略時は X。Apple は App Store Guideline 4.8 対応で追加。
   * kimito はアプリ内の認証セッションで kimito.link に入り、カスタムスキームで戻る。
   * Web は Clerk 標準 <SignIn /> がボタンを描画するため provider を使うのはネイティブのみ。
   */
  login: (
    returnUrl?: string,
    forceSwitch?: boolean,
    provider?: "x" | "apple" | "kimito",
  ) => Promise<LoginOutcome>;
  /**
   * App Review 用デモアカウント（ID＋パスワード）でログイン。ネイティブのログイン画面だけが使う。
   * 失敗時は画面に出す文言を message にした Error を投げる。guest ルートには無い。
   */
  loginWithReviewDemo?: (loginId: string, password: string) => Promise<void>;
  /** アプリへの戻りを受けたとき、ログインを続ける（ネイティブのみ。guest ルートには無い）。 */
  completeNativeOAuthCallback?: (
    params: Record<string, string | string[] | undefined>,
  ) => Promise<NativeOAuthCallbackOutcome>;
};

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export function AuthContextProvider({
  value,
  children,
}: {
  value: AuthState;
  children: ReactNode;
}) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function resolveGuestReturnUrl(returnUrl?: string): string {
  if (typeof returnUrl !== "string" || !returnUrl) return "/";
  const normalized = stripTabsGroupPrefix(returnUrl);
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

/** Clerk 非ロード guest ルート用（Web トップ `/` 等）。login は /sign-in へ直行。 */
export function GuestAuthProvider({ children }: { children: ReactNode }) {
  const login = useCallback(async (returnUrl?: string) => {
    const safeReturnUrl = typeof returnUrl === "string" ? returnUrl : undefined;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = buildSignInAutoXHref(
        resolveGuestReturnUrl(safeReturnUrl),
      );
      return "redirected" as const;
    }
    throw new Error("Guest login is only supported on web");
  }, []);

  const logout = useCallback(async () => {
    const Auth = await import("@/lib/_core/auth");
    await Auth.removeSessionToken();
    await Auth.clearUserInfo();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user: null,
      loading: false,
      error: null,
      isAuthenticated: false,
      isAuthReady: true,
      isAuthReadyForUI: true,
      refresh: async () => {},
      logout,
      login,
    }),
    [login, logout],
  );

  return <AuthContextProvider value={value}>{children}</AuthContextProvider>;
}
