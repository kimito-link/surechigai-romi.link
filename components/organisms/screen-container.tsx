import { Platform, View, type ViewProps } from "react-native";
import { useSegments } from "expo-router";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { cn } from "@/lib/utils";
import { AppHeader, type AppHeaderProps } from "@/components/organisms/app-header";
import { WebFixedTabBar } from "@/components/organisms/web-fixed-tab-bar";
import { useAppChromeInset } from "@/hooks/use-app-chrome-inset";
import { goBackOrHome } from "@/components/molecules/native-subpage-bar";
import { HeaderBackButton } from "@/components/molecules/header-back-button";

export interface ScreenContainerProps extends ViewProps {
  edges?: Edge[];
  className?: string;
  containerClassName?: string;
  safeAreaClassName?: string;
  /** Web で固定ヘッダー + フッターを付ける（既定 true） */
  withChrome?: boolean;
  headerProps?: AppHeaderProps;
  headerSlot?: React.ReactNode;
  showFooter?: boolean;
  /**
   * ネイティブのタブ外画面のヘッダーに出す画面名。省略時は headerProps.title、
   * どちらも無ければアプリ名。
   */
  nativeTitle?: string;
  /**
   * ネイティブのタブ外画面に、タブ画面と同じヘッダー（戻る＋ロゴ＋アカウント＋メニュー）と
   * 下のタブバーを付ける（既定 true）。読み込み中の一瞬だけの画面などは false。
   */
  nativeChrome?: boolean;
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
  ...props
}: ScreenContainerProps) {
  const segments = useSegments();
  const inTabs = segments[0] === "(tabs)";
  const chrome = useAppChromeInset();
  const showFooterBar = showFooter ?? (withChrome && !inTabs);
  const embedHeader = withChrome && !inTabs;
  const subpageTitle = nativeTitle ?? headerProps?.title;
  /*
   * ★2026-12-23 りんくさん「相手のアカウントにとんだら、ヘッダー・フッター・ハンバーガーメニューが無くて不便」。
   *   ネイティブでは Web の固定ヘッダー／フッターを描かず、タブ外の画面（相手の軌跡 /u/・都道府県・
   *   プレミアム・規約など）は「戻る＋画面名」の帯だけか、何も無かった（/u/ は画面名を渡しておらず帯すら無し）。
   *   タブ外でもタブ画面と同じヘッダー（戻る・ロゴ・アカウント・メニュー）と下のタブバーを出す。
   */
  const showNativeChrome = Platform.OS !== "web" && !withChrome && !inTabs && nativeChrome;

  const content = (
    <SafeAreaView
      edges={
        withChrome
          ? edges
          : ["top", "left", "right", ...(inTabs || showNativeChrome ? [] : (["bottom"] as Edge[]))]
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
      {showNativeChrome ? (
        <AppHeader
          variant="compact"
          showTagline={false}
          {...headerProps}
          title={subpageTitle ?? headerProps?.title}
          leftElement={
            headerProps?.leftElement ?? (
              <HeaderBackButton onPress={goBackOrHome} />
            )
          }
        />
      ) : null}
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
        {showNativeChrome ? <WebFixedTabBar /> : null}
      </View>
    );
  }

  return (
    <View
      className={cn("flex-1", "bg-background", containerClassName)}
      style={{ overflow: "hidden" }}
      {...props}
    >
      {embedHeader ? headerSlot ?? <AppHeader {...headerProps} /> : null}
      {content}
      {showFooterBar ? <WebFixedTabBar /> : null}
    </View>
  );
}
