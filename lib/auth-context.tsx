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
import type { KimitoSheetResult } from "@/lib/auth/kimito-sheet-result";

export type AuthUser = AuthUserType;
export type { KimitoSheetResult };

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
   * シートを閉じたときは { kind: "cancelled", method: "kimito" }、
   * success 以外で完了しなかったときは { kind: "failed", method: "kimito" }。
   * X / Apple と、成功・Web の遷移は undefined（従来どおり）。
   * Web は Clerk 標準 <SignIn /> がボタンを描画するため provider を使うのはネイティブのみ。
   */
  login: (
    returnUrl?: string,
    forceSwitch?: boolean,
    provider?: "x" | "apple" | "kimito",
  ) => Promise<void | KimitoSheetResult>;
  /**
   * App Review 用デモアカウント（ID＋パスワード）でログイン。ネイティブのログイン画面だけが使う。
   * 失敗時は画面に出す文言を message にした Error を投げる。guest ルートには無い。
   */
  loginWithReviewDemo?: (loginId: string, password: string) => Promise<void>;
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
  const login: AuthState["login"] = useCallback(async (returnUrl?: string) => {
    const safeReturnUrl = typeof returnUrl === "string" ? returnUrl : undefined;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = buildSignInAutoXHref(
        resolveGuestReturnUrl(safeReturnUrl),
      );
      return;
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
