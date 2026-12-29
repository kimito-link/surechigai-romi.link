import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { Platform, View, type ViewProps } from "react-native";
import { useSegments } from "expo-router";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { cn } from "@/lib/utils";
import { AppHeader, type AppHeaderProps } from "@/components/organisms/app-header";
import { AppFixedTabBar } from "@/components/organisms/web-fixed-tab-bar";
import { useAppChromeInset } from "@/hooks/use-app-chrome-inset";
import { goBackOrHome } from "@/components/molecules/native-subpage-bar";
import { HeaderBackButton } from "@/components/molecules/header-back-button";
import { WebSideNav, useWebSideNavActive, WEB_SIDE_NAV_WIDTH } from "@/components/organisms/web-side-nav";
import { WebAppFooter } from "@/components/organisms/web-app-footer";
import { useAuth } from "@/hooks/use-auth";
import { computeTabHeaderSpacerHeight } from "@/lib/layout/header-chrome";

export interface ScreenContainerProps extends ViewProps {
  edges?: Edge[];
  className?: string;
  containerClassName?: string;
  safeAreaClassName?: string;
  /** Web で固定ヘッダー + フッターを付ける（既定 true） */
  withChrome?: boolean;
  headerProps?: AppHeaderProps;
  headerSlot?: React.ReactNode;
  /**
   * タブ外の画面に下のメニューを付けるか。既定はタブ外なら付ける（Web・アプリとも）。
   * ★外すのはログイン途中など、メニューを押すと流れが壊れる画面だけにする。
   */
  showFooter?: boolean;
  /**
   * ネイティブのタブ外画面のヘッダーに出す画面名。省略時は headerProps.title、
   * どちらも無ければアプリ名。
   */
  nativeTitle?: string;
  /**
   * ネイティブのタブ外画面に、タブ画面と同じヘッダー（戻る＋ロゴ＋アカウント＋メニュー）と
   * 下のメニューを付ける（既定 true＝新しい画面にも最初から付く）。
   * ★外すのは、画面側で AppHeader を描くログアウト画面のように、付けると二重・流れが壊れる画面だけ。
   */
  nativeChrome?: boolean;
  /**
   * Web で headerSlot に独自ヘッダーを渡すときの、そのヘッダーの高さ。
   * 省略時は headerProps.variant から決める（compact なら細いヘッダー分だけ空ける）。
   */
  headerSlotHeight?: number;
}

export function ScreenContainer({
  children,
  edges = ["left", "right"],
  className,
  containerClassName,
  safeAreaClassName,
  style,
  withChrome = Platform.OS === "web",
  headerProps,
  headerSlot,
  showFooter,
  nativeTitle,
  nativeChrome = true,
  headerSlotHeight,
  ...props
}: ScreenContainerProps) {
  const { width: windowWidth } = useWindowDimensions();
  const { user, isAuthReadyForUI } = useAuth();
  /*
   * ★2026-12-24 ユーザー目線の点検: タブ外の Web 画面（当日ページ /e/・会場のいま・相手の軌跡 /u/）は
   *   細いヘッダー（約62px）なのに、太いヘッダー分（124px）の余白を取っていて、本文の上に空白の帯が出ていた。
   *   実際に描くヘッダーの高さだけ空ける（狭い画面でアカウントが2段目に出る分は含める）。
   */
  const segments = useSegments();
  const inTabs = segments[0] === "(tabs)";
  // ★2026-12-26: Web のタブ外の画面も、アプリと同じ細いヘッダー（戻る＋画面名）を描く（下の subpageHeader）。
  const webSubpageHeader = withChrome && !inTabs && nativeChrome && headerSlot == null;
  const headerChromeHeight =
    headerSlot != null && headerSlotHeight != null
      ? headerSlotHeight
      : headerSlot == null && (webSubpageHeader || headerProps?.variant === "compact")
        ? computeTabHeaderSpacerHeight({
            variant: "compact",
            windowWidth,
            hasLoggedInAccountRow: Boolean(isAuthReadyForUI && user),
          })
        : undefined;
  const chrome = useAppChromeInset(undefined, headerChromeHeight);
  const sideNavActive = useWebSideNavActive();
  /*
   * ★2026-12-23 りんくさん「相手のアカウントにとんだら、ヘッダー・フッター・ハンバーガーメニューが無くて不便」。
   *   ネイティブのタブ外の画面（相手の軌跡 /u/・都道府県・プレミアム・規約など）は「戻る＋画面名」の帯だけか、
   *   何も無かった。タブ外でもタブ画面と同じヘッダー（戻る・ロゴ・アカウント・メニュー）と下のメニューを出す。
   */
  const showNativeChrome = Platform.OS !== "web" && !withChrome && !inTabs && nativeChrome;
  // ★2026-12-23: アプリのタブ外の画面にも既定で下のメニューを付ける（以前は Web だけだった）。
  const showFooterBar = (Platform.OS === "web" || nativeChrome) && (showFooter ?? !inTabs);
  // nativeChrome={false}（ログアウトのように画面側で AppHeader を描く画面）は Web でも枠のヘッダーを重ねない。
  const embedHeader = withChrome && !inTabs && nativeChrome;
  /*
   * ★2026-12-24 ユーザー目線の点検: PC 幅のタブ外の画面は、ヘッダーだけ左のサイドナビ分（200px）ずれ、
   *   サイドナビ自体は無く、左に空白の帯＋スマホ用の下のメニューが横いっぱいに間延びしていた。
   *   タブ画面と同じく左のサイドナビ＋細いフッターにそろえる（独自ヘッダーの /u/ は従来どおり）。
   */
  const desktopSideNav = withChrome && embedHeader && !headerSlot && sideNavActive && showFooterBar;
  const subpageTitle = nativeTitle ?? headerProps?.title;
  // ★2026-12-26 りんくさん「WEB 版もヘッダー・フッターなどコンポーネント化ができてない。アプリ版と同じにして」。
  //   Web のタブ外の画面（都道府県・規約・プレミアムなど）は、画面ごとの headerProps のまま太いヘッダー
  //   （アプリ名＋版＋看板コピー＋居場所ON）を描き、タブ画面（画面名だけの細いヘッダー）と高さも見出しも違っていた。
  //   アプリのタブ外の画面と同じ1つの部品（細いヘッダー・戻る・画面名・メニュー）を Web でも使う。
  const subpageHeader = (
    <AppHeader
      {...headerProps}
      variant="compact"
      showTagline={false}
      title={subpageTitle}
      leftElement={headerProps?.leftElement ?? <HeaderBackButton onPress={goBackOrHome} />}
    />
  );

  const content = (
    <SafeAreaView
      edges={
        withChrome
          ? edges
          : ["top", "left", "right", ...(inTabs || showFooterBar ? [] : (["bottom"] as Edge[]))]
      }
      className={cn("flex-1", safeAreaClassName)}
      style={[
        { overflow: "hidden" },
        withChrome
          ? {
              paddingTop: chrome.paddingTop,
              paddingBottom: chrome.paddingBottom,
            }
          : undefined,
        style,
      ]}
    >
      {showNativeChrome ? subpageHeader : null}
      <View className={cn("flex-1", className)} style={{ overflow: "hidden" }}>
        {children}
      </View>
    </SafeAreaView>
  );

  if (!withChrome) {
    return (
      <View
        className={cn("flex-1", "bg-background", containerClassName)}
        style={{ overflow: "hidden" }}
        {...props}
      >
        {content}
        {showFooterBar ? <AppFixedTabBar /> : null}
      </View>
    );
  }

  if (desktopSideNav) {
    return (
      <View
        className={cn("flex-1", "bg-background", containerClassName)}
        style={{ overflow: "hidden" }}
        {...props}
      >
        {subpageHeader}
        <View style={{ flex: 1, marginLeft: WEB_SIDE_NAV_WIDTH }}>{content}</View>
        <WebSideNav />
        <WebAppFooter />
      </View>
    );
  }

  return (
    <View
      className={cn("flex-1", "bg-background", containerClassName)}
      style={{ overflow: "hidden" }}
      {...props}
    >
      {embedHeader ? headerSlot ?? subpageHeader : null}
      {content}
      {showFooterBar ? <AppFixedTabBar /> : null}
    </View>
  );
}
