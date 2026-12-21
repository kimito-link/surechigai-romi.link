/**
 * どのタブからでも1タップでチェックインできる浮きボタン（2026-12-21 りんくさん
 * 「チェックインを促してシェアされることで広まるので、全ページあらゆる箇所に置きたい」）。
 *
 * - 見た目は既存の CheckinCtaButton（橙の丸ボタン）をそのまま使い、位置だけここで決める。
 * - ログイン済みのタブ画面だけに出す（TabAuthenticatedExtras から描画）。
 * - 現在地タブ自身には出さない（画面内に大きなボタンがあるため）。
 * - 押すと現在地タブへ移り、`start` パラメータでそのまま測位を始める。
 * - 位置はタブバーの真上・右下。Web はタブバーが position:fixed なので fixed で重ねる。
 */
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBar, WEB_TAB_BAR_HEIGHT } from "@/theme/tokens";
import { CheckinCtaButton } from "@/components/molecules/checkin-cta-button";
import { useWebSideNavActive } from "@/components/organisms/web-side-nav";
import { WEB_APP_FOOTER_HEIGHT } from "@/components/organisms/web-app-footer";

/** 現在地タブ（およびその配下）では出さない */
export function shouldShowCheckinFab(pathname: string): boolean {
  return !(pathname === "/checkin" || pathname.startsWith("/checkin/"));
}

export function CheckinFab() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const sideNavActive = useWebSideNavActive();
  const { width } = useWindowDimensions();

  if (!shouldShowCheckinFab(pathname)) return null;

  const gap = 12;
  const bottom =
    Platform.OS === "web"
      ? (sideNavActive ? WEB_APP_FOOTER_HEIGHT : WEB_TAB_BAR_HEIGHT) + gap
      : tabBar.bodyHeight + Math.max(insets.bottom, 8) + gap;
  const right = width >= 480 ? 24 : 14;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        Platform.OS === "web" ? ({ position: "fixed", zIndex: 110 } as object) : null,
        { bottom, right },
      ]}
    >
      <CheckinCtaButton label="チェックイン" compact autoStart testID="checkin-fab" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    zIndex: 50,
  },
});
