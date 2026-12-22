// TextDecoder のポリフィルは index.js（expo-router より前）で適用済み。
// ここに書いても間に合わない＝ルート走査で先に h3-js が読まれるため。
import "@/lib/bootstrap/global-css";
import "@/lib/bootstrap/reanimated-init";
/**
 * ★2026-08-16: この _layout チャンクが CDN_CACHE_EPOCH を（間接にも）参照して
 * いなかったため、エポックを上げても _layout だけ内容が変わらず**改名されず**、
 * 古い _layout が残って子チャンクの旧URLを指し続けていた
 * （実測: __common は新 web-trail-map を指すのに _layout は旧を指していた）。
 * エポックを直接参照して、汚染払いが必ず _layout まで届くようにする。
 */
import { CDN_CACHE_EPOCH } from "@/theme/tokens";

/* エポックを実際に「使う」。import しただけだと最適化で落ちて改名に効かない。
   モジュール読み込み時に1度だけ実行し、描画には一切関与しない。 */
if (typeof document !== "undefined") {
  document.documentElement.dataset.cdnEpoch = String(CDN_CACHE_EPOCH);
}
import { usePathname } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppNavigationStack } from "@/components/providers/app-navigation-stack";
import { AccessibilityInfo, Alert, Platform, View, Text } from "react-native";
import { OAUTH_NOT_READY_MESSAGE } from "@/lib/auth/oauth-result";
import { ThemeProvider } from "@/lib/theme-provider";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import type { EdgeInsets, Rect } from "react-native-safe-area-context";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ErrorBoundaryLite } from "@/components/ui/error-boundary-lite";
import {
  shouldDeferTrpcOnGuestWeb,
  shouldUseGuestWebShell,
} from "@/lib/clerk-public-routes";
import { startDeferredWebBootstrap } from "@/lib/bootstrap/web-bootstrap";
import { prefetchGuestTabChunks, prefetchHeavyTabChunks } from "@/lib/bootstrap/prefetch-tab-chunks";
import { isBootVeilReleasedByLandingScreen, registerNativeSplashHide, releaseBootVeil } from "@/lib/boot-veil";
import { BOOT } from "@/theme/tokens/boot";
import { GuestWebProviders } from "@/components/providers/guest-web-providers";
import { GuestAuthProvider, AuthContextProvider, type AuthState } from "@/lib/auth-context";
import { DormantTrpcProvider } from "@/components/providers/dormant-trpc-provider";
import { GestureRoot } from "@/components/providers/gesture-root";
import { WebDocumentHead } from "@/components/brand/web-document-head";
import { navigateReplace } from "@/lib/navigation";
import { AutoAdvanceToX } from "@/components/auth/auto-advance-to-x";
import { UpdateNotificationHost } from "@/components/providers/update-notification-host";
import { StoreUpdateBanner } from "@/components/providers/store-update-prompt";

/**
 * ★重要: ClerkRootProvider は lazy() ではなく手動 import で読み込む。
 * 理由(2026-07-11 実測で発見した重大バグ): lazy()+Suspense で {stack}(=AppNavigationStack,
 * React NavigationのStack/Tabs一式)を子として渡すと、chunk解決までの間 stack が
 * Reactツリーから一度アンマウントされ、解決後に再マウントされる。この再マウント時に
 * React Navigationが「URLに基づく初期state」ではなく既定のindex(=先頭タブ"index"/"/")
 * から作り直され、window.history.replaceState('/') を呼ぶ。結果、認証済みユーザーが
 * /map 等どのタブへ直接アクセス(フルページロード)しても例外なく "/" へ落ちる
 * (タブクリックでの遷移は再マウントを経ないため無症状=長期間気づかれなかった)。
 * 対策: chunk自体は動的importのまま(バンドル分割は維持)、Suspenseで stack を
 * アンマウントさせず、モジュール解決を useState+useEffect で管理する。
 */
type ClerkRootProviderComponentType = (props: { children: ReactNode }) => ReactNode;
type AuthProviderComponents = {
  ClerkRootProvider: ClerkRootProviderComponentType;
  OnboardingGate: ClerkRootProviderComponentType;
};
let authProvidersPromise: Promise<AuthProviderComponents> | null = null;
function loadAuthProviders(): Promise<AuthProviderComponents> {
  if (!authProvidersPromise) {
    authProvidersPromise = Promise.all([
      import("@/components/providers/clerk-root-provider"),
      import("@/components/providers/onboarding-gate"),
    ])
      .then(([clerk, gate]) => ({
        ClerkRootProvider: clerk.ClerkRootProvider,
        OnboardingGate: gate.OnboardingGate,
      }))
      /* ★失敗したメモを残さない（2026-08-21）。
         reject 済みの Promise を掴んだままだと `if (!authProvidersPromise)` の
         ガードで再生成されず、**アプリを再起動するまで永久に復帰しない**。
         認証プロバイダが永久に null ＝ isAuthReadyForUI が永久に false になり、
         ログインボタンが永久に「接続中…」で固まる（無反応より悪い）。
         失敗は記憶せず、次のマウントで素直に再試行させる。 */
      .catch((e: unknown) => {
        authProvidersPromise = null;
        throw e;
      });
  }
  return authProvidersPromise;
}
/**
 * ClerkRootProvider と OnboardingGate の両chunkが揃ったら一括で返す(揃うまで null)。
 *
 * ★2026-08-17: `enabled` を追加した。それまで無条件に読み込んでいたため、
 * **未ログインのゲストでも clerk-root-provider chunk 762KB を取得**していた
 * （実測: ゲストのトップページで読まれるJS 2126KB のうち最大がこれ）。
 * ゲストWebシェルでは ClerkRootProvider を描画しないので、chunk も要らない。
 * TBT 1,780ms の主因（Script Evaluation 2,127ms）に効く。
 */
function useAuthProviderComponents(enabled: boolean): AuthProviderComponents | null {
  const [components, setComponents] = useState<AuthProviderComponents | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let canceled = false;
    void loadAuthProviders().then((m) => {
      if (!canceled) setComponents(m);
    });
    return () => {
      canceled = true;
    };
  }, [enabled]);
  return components;
}

const DEFAULT_WEB_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_WEB_FRAME: Rect = { x: 0, y: 0, width: 0, height: 0 };

/**
 * ★ディープリンク自己復元(2026-07-11 実測バグの恒久対策):
 * 認証プロバイダ(動的import)の解決時にラッパー構成が
 * 「placeholder → OnboardingGate>ClerkRootProvider」へ切り替わる。Reactは親の型系譜が
 * 変わった子を必ずアンマウントするため、stack(React Navigation一式)はこの瞬間に
 * 再マウントされ、ナビゲーション状態が既定(先頭タブ"/")から作り直される。
 * → 結果、認証済みユーザーの /map 等への直アクセスが例外なく "/" に落ちていた。
 * Suspense/lazyを外しても「ラッパー差し替え=子の再マウント」は構造的に避けられないため、
 * モジュール評価時(ルーターが動く前)に元のURLを捕捉し、再マウント後に "/" へ
 * 戻されていたら一度だけ元のパスへ戻す。
 */
const INITIAL_WEB_PATH =
  Platform.OS === "web" && typeof window !== "undefined"
    ? `${window.location.pathname}${window.location.search}`
    : null;

function RestoreDeepLinkAfterAuthBoot() {
  const pathname = usePathname();
  const doneRef = useRef(false);
  const userInteractedRef = useRef(false);

  // ユーザーが自分でタブ移動した場合は復元しない(意図の尊重)
  useEffect(() => {
    // ★ネイティブでは何もしない（2026-08-19・iOS 518 却下の真因）。
    //   この復元はブラウザの直リンク着地だけが対象で、ネイティブには不要。
    //   React Native の Hermes には `window` は存在するが
    //   `addEventListener` が無いため、`typeof window === "undefined"` の
    //   ガードをすり抜けて `undefined is not a function` で落ちる。
    //   ErrorBoundary が「エラーが発生しました」を出し、審査は
    //   Guideline 2.1(a) "an error displayed upon launch" と書いてくる。
    if (Platform.OS !== "web") return;
    if (typeof window === "undefined") return;
    if (typeof window.addEventListener !== "function") return;
    const mark = () => {
      userInteractedRef.current = true;
    };
    window.addEventListener("pointerdown", mark, true);
    window.addEventListener("keydown", mark, true);
    return () => {
      window.removeEventListener("pointerdown", mark, true);
      window.removeEventListener("keydown", mark, true);
    };
  }, []);

  // 固定タイマーではなく pathname の変化に反応する:
  // chunk解決が遅い環境では "/" への転落がマウントから1秒以上後に起きるため、
  // タイマー方式だと競走に負ける(実測)。転落を検知した瞬間に一度だけ復元する。
  useEffect(() => {
    if (doneRef.current) return;
    if (!INITIAL_WEB_PATH || INITIAL_WEB_PATH === "/") {
      doneRef.current = true;
      return;
    }
    if (userInteractedRef.current) {
      doneRef.current = true;
      return;
    }
    // ブート起因の転落はページ読込から十数秒以内に起きる。それ以降は関与しない
    if (typeof performance !== "undefined" && performance.now() > 15000) {
      doneRef.current = true;
      return;
    }
    if (pathname === "/") {
      doneRef.current = true;
      navigateReplace.withUrl(INITIAL_WEB_PATH);
    }
  }, [pathname]);
  return null;
}

/** ClerkRootProvider chunk 解決待ちの一瞬だけ配る、安全な「ロード中」AuthState。 */
const AUTH_LOADING_PLACEHOLDER: AuthState = {
  user: null,
  loading: true,
  error: null,
  isAuthenticated: false,
  isAuthReady: false,
  isAuthReadyForUI: false,
  refresh: async () => {},
  logout: async () => {},
  /* ★no-op にしないこと（2026-08-21 build 520 / 2026-08-28 build 529 の実体）。
     ここは Clerk chunk 解決待ちの一瞬だけ配られる暫定値だが、その一瞬に
     利用者がログインボタンを押すことは実際に起きる（審査は初回起動＝キャッシュ空）。
     ★`async () => {}` だと押しても本当に何も起きず、エラーすら出ない。
     ⟹ 押されたら「見えるエラー」を出して、押した事実が利用者に伝わるようにする。
     ★ボタンを disabled にする方向では直さない（押せない方が却下より悪い）。 */
  login: async () => {
    Alert.alert("もう一度お試しください", OAUTH_NOT_READY_MESSAGE);
  },
};

function MissingClerkKeyScreen() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#F0F4F8",
        padding: 20,
      }}
    >
      <Text style={{ color: "#DC2626", fontSize: 20, fontWeight: "bold", marginBottom: 10 }}>
        セットアップエラー
      </Text>
      <Text style={{ color: "#334155", fontSize: 16, textAlign: "center", marginBottom: 20 }}>
        Clerkの公開鍵 (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) が設定されていません。
        VercelのEnvironment Variables、またはローカルの.envを確認してください。
      </Text>
    </View>
  );
}

function AppShell({ children, liteBoundary = false }: { children: ReactNode; liteBoundary?: boolean }) {
  const Boundary = liteBoundary ? ErrorBoundaryLite : ErrorBoundary;
  const Shell = liteBoundary && Platform.OS === "web" ? View : GestureRoot;
  return (
    <Boundary screenName="App">
      <Shell style={{ flex: 1, width: "100%", maxWidth: "100%", overflow: "hidden", backgroundColor: "#F0F4F8" }}>
        {children}
      </Shell>
    </Boundary>
  );
}

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const pathname = usePathname();
  const initialInsets = initialWindowMetrics?.insets ?? DEFAULT_WEB_INSETS;
  const initialFrame = initialWindowMetrics?.frame ?? DEFAULT_WEB_FRAME;

  const [insets] = useState<EdgeInsets>(initialInsets);
  const [frame] = useState<Rect>(initialFrame);

  const useGuestWebShell = Platform.OS === "web" && shouldUseGuestWebShell(pathname);
  const deferNativeWind = useGuestWebShell && shouldDeferTrpcOnGuestWeb(pathname);

  // ネイティブの起動画面は、最初の実画面が描かれてから一度だけフェードする。
  // hide は2フレーム待つ。useLayoutEffect の中で即隠すと、描画前の黒いビューが透ける。
  useEffect(() => {
    if (Platform.OS === "web") return;
    let SplashScreen: {
      setOptions: (opts: { duration: number; fade: boolean }) => void;
      hideAsync: () => Promise<void>;
    };
    try {
      SplashScreen = require("expo-splash-screen");
    } catch {
      return;
    }
    registerNativeSplashHide(() => {
      const hide = () => {
        void (async () => {
          let reduce = false;
          try {
            reduce = await AccessibilityInfo.isReduceMotionEnabled();
          } catch {
            reduce = false;
          }
          try {
            SplashScreen.setOptions({ duration: reduce ? 0 : BOOT.fadeMs, fade: !reduce });
            await SplashScreen.hideAsync();
          } catch {
            /* すでに隠れている */
          }
        })();
      };
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => requestAnimationFrame(hide));
      } else {
        setTimeout(hide, 32);
      }
    });
  }, []);

  // +html.tsx のブートベール解除。タブと公開プロフィールは、画面の中身が出た時に画面自身が外す。
  // ここで先に外すと、読み込み中の別画面が露出する。それ以外はマウント時点で外す。
  useEffect(() => {
    if (!isBootVeilReleasedByLandingScreen(pathname)) releaseBootVeil();
  }, []);

  useEffect(() => {
    const id = setTimeout(releaseBootVeil, 6000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") {
      const cancelBootstrap = startDeferredWebBootstrap();
      const cancelPrefetch = useGuestWebShell ? prefetchGuestTabChunks() : prefetchHeavyTabChunks();
      return () => {
        cancelBootstrap();
        cancelPrefetch();
      };
    }

    void (async () => {
      const [{ registerServiceWorker }, { setupChunkRecover }, { initSentry }] =
        await Promise.all([
          import("@/lib/service-worker"),
          import("@/lib/pwa/chunk-recover"),
          import("@/lib/sentry"),
        ]);
      registerServiceWorker();
      setupChunkRecover();
      setTimeout(() => {
        void initSentry();
      }, 2000);
    })();
  }, [useGuestWebShell]);

  useEffect(() => {
    if (useGuestWebShell) return;
    void import("@/lib/api").then(({ startNetworkMonitoring, stopNetworkMonitoring }) => {
      startNetworkMonitoring();
    });
    return () => {
      void import("@/lib/api").then(({ stopNetworkMonitoring }) => stopNetworkMonitoring());
    };
  }, [useGuestWebShell]);

  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? { insets: initialInsets, frame: initialFrame };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top: Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, [initialInsets, initialFrame]);

  const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const isMissingClerkKey = !clerkKey;

  // stack は「同一の要素インスタンス」としてどの分岐でも同じ位置に描画する。
  // 認証プロバイダ chunk の解決待ちを理由に stack ごとアンマウントしない(上のコメント参照)。
  const stack = <AppNavigationStack />;
  /* ゲストWebシェルでは ClerkRootProvider を描画しないので chunk も読まない
     （読むと 762KB が無駄になり TBT を押し上げる。2026-08-17 実測）。 */
  const authProviders = useAuthProviderComponents(!useGuestWebShell);

  let appContent: ReactNode;
  if (isMissingClerkKey) {
    appContent = <MissingClerkKeyScreen />;
  } else if (useGuestWebShell) {
    appContent = (
      <GuestAuthProvider>
        <GuestWebProviders>{stack}</GuestWebProviders>
      </GuestAuthProvider>
    );
  } else if (authProviders) {
    const { ClerkRootProvider, OnboardingGate } = authProviders;
    appContent = (
      <OnboardingGate>
        <ClerkRootProvider>
          {stack}
          <RestoreDeepLinkAfterAuthBoot />
        </ClerkRootProvider>
      </OnboardingGate>
    );
  } else {
    // 両chunk解決待ちの一瞬だけ: useAuth() が「AuthProvider外」で例外を投げないよう、
    // isAuthReady=false の安全なプレースホルダ値を配る。stack はそのまま描画し続ける。
    // (tabs)配下の全画面は isAuthReady/isAuthReadyForUI でローディング分岐する既存設計。
    // DormantTrpcProvider も必須: ここには本物の tRPC Provider が無いため、ゲートしていない
    // tRPCフック持ち（ヘッダー・/visit・/nearby 等）が「Unable to find tRPC Context」で墜落していた
    // (2026-12-05 夜の自動巡回で実測)。通信しない Provider を置き、useTrpcReady() は false を配る。
    appContent = (
      <DormantTrpcProvider>
        <AuthContextProvider value={AUTH_LOADING_PLACEHOLDER}>{stack}</AuthContextProvider>
      </DormantTrpcProvider>
    );
  }

  const shouldOverrideSafeArea = Platform.OS === "web";

  return (
    <ThemeProvider deferNativeWind={deferNativeWind}>
      <WebDocumentHead />
      {/* ★AutoAdvanceToXはstack(appContent)の外に置く(2026-09-30実損対応)。
          appContentはisMissingClerkKey/useGuestWebShell/authProviders解決状況で
          親コンポーネントの型が変わり、そのたびstack以下が丸ごと再マウントされる
          既知の構造(上のコメント参照)。この位置ならAuthProvider切り替えの影響を
          受けず、useEffectの多重実行(=X認可への自動click中にコンポーネントが
          再マウントされ遷移が握りつぶされる不具合)を避けられる。 */}
      <AutoAdvanceToX />
      <UpdateNotificationHost />
      <SafeAreaProvider initialMetrics={providerInitialMetrics}>
        {shouldOverrideSafeArea ? (
          <SafeAreaFrameContext.Provider value={frame}>
            <SafeAreaInsetsContext.Provider value={insets}>
              <AppShell liteBoundary={useGuestWebShell}>{appContent}</AppShell>
            </SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
        ) : (
          <AppShell liteBoundary={useGuestWebShell}>{appContent}</AppShell>
        )}
        {/* アプリが古い版のとき、下にストアでの更新の案内を出す（Web では何もしない）。 */}
        {Platform.OS === "web" ? null : <StoreUpdateBanner />}
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
