import { Platform, View, type ViewProps } from "react-native";
import { useSegments } from "expo-router";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { cn } from "@/lib/utils";
import { AppHeader, type AppHeaderProps } from "@/components/organisms/app-header";
import { WebFixedTabBar } from "@/components/organisms/web-fixed-tab-bar";
import { useAppChromeInset } from "@/hooks/use-app-chrome-inset";
import { NativeSubpageBar } from "@/components/molecules/native-subpage-bar";
import { resolveNativeSubpageBar } from "@/lib/navigation/native-subpage-bar";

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
   * ネイティブのタブ外画面で、上に出す「戻る＋画面名」の帯の画面名。
   * 省略時は headerProps.title、どちらも無ければアプリ名（すれ違ひ通信）。
   * ★2026-12-23 から、タブ外の画面では画面名が無くても帯を出す（相手のページに戻るボタンが無かった）。
   */
  nativeTitle?: string;
  /**
   * 画面側で戻るボタン付きの見出しを持っているときだけ true（帯が二重になるのを防ぐ）。
   * true にする画面は、その見出しの戻るボタンが履歴なしでも動くこと（goBackOrHome を使う）。
   */
  hideNativeSubpageBar?: boolean;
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
  hideNativeSubpageBar,
  ...props
}: ScreenContainerProps) {
  const segments = useSegments();
  const inTabs = segments[0] === "(tabs)";
  const chrome = useAppChromeInset();
  const showFooterBar = showFooter ?? (withChrome && !inTabs);
  const embedHeader = withChrome && !inTabs;
  const nativeSubpageBar = resolveNativeSubpageBar({
    platform: Platform.OS,
    withChrome,
    inTabs,
    nativeTitle,
    headerTitle: headerProps?.title,
    hideNativeSubpageBar,
  });

  const content = (
    <SafeAreaView
      edges={
        withChrome
          ? edges
          : ["top", "left", "right", ...(inTabs ? [] : (["bottom"] as Edge[]))]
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
      {nativeSubpageBar.show ? <NativeSubpageBar title={nativeSubpageBar.title} /> : null}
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
