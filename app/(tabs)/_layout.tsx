/**
 * タブレイアウト — 認証済みのみ Tutorial + presence runners（ゲスト bundle から分離）
 */
import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { Tabs } from "expo-router/js-tabs";
import { color } from "@/theme/tokens";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/atoms/haptic-tab";
import { IconSymbol } from "@/components/atoms/icon-symbol";
import { Platform, View, type ColorValue } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { PostTabIcon } from "@/components/post/post-tab-icon";
import { TAB_BAR_BODY_HEIGHT } from "@/hooks/use-tab-bar-inset";
import { lazy, Suspense } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  WebSideNav,
  useWebSideNavActive,
  WEB_SIDE_NAV_WIDTH,
} from "@/components/organisms/web-side-nav";
import { WebAppFooter } from "@/components/organisms/web-app-footer";

const CheckinTabIconAuthenticated = lazy(() =>
  import("@/components/tabs/checkin-tab-icon-authenticated").then((m) => ({
    default: m.CheckinTabIconAuthenticated,
  })),
);
const TabAuthenticatedChrome = lazy(() =>
  import("@/components/tabs/tab-authenticated-chrome").then((m) => ({
    default: m.TabAuthenticatedChrome,
  })),
);

function CheckinTabIcon({ color: iconColor }: { color: string }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <IconSymbol size={26} name="location.fill" color={iconColor} />;
  }
  return (
    <Suspense fallback={<IconSymbol size={26} name="location.fill" color={iconColor} />}>
      <CheckinTabIconAuthenticated iconColor={iconColor} />
    </Suspense>
  );
}

function TabNav() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const sideNavActive = useWebSideNavActive();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = TAB_BAR_BODY_HEIGHT + bottomPadding;
  const compactTabs = windowWidth < 480;
  // iPhone SE 1st 等 360px 未満では 1タブ約53px しかなく、10px でも「マイページ」が切れる
  const tinyTabs = windowWidth < 360;

  return (
    <View style={{ flex: 1, marginLeft: sideNavActive ? WEB_SIDE_NAV_WIDTH : 0 }}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: color.accentPrimary,
          tabBarInactiveTintColor: color.textMuted,
          headerShown: false,
          tabBarButton: HapticTab,
          // ★2026-11-13 スマホでも名前を出す。アイコンだけだと何の画面か分からなかった（実機で確認）。
          tabBarShowLabel: true,
          tabBarAllowFontScaling: false,
          // ★2026-11-22 タブが6つ（みんな を追加）になり、スマホ幅で「マイページ」が「マイペ…」に切れた。
          //   幅の狭い画面では1px小さくし、左右の余白を詰めて収める（DESIGN.md: 文字を切らない）。
          tabBarLabelStyle: {
            fontWeight: "700",
            fontSize: tinyTabs ? 9 : compactTabs ? 10 : 11,
            letterSpacing: tinyTabs ? -0.5 : compactTabs ? -0.3 : 0,
          },
          tabBarIconStyle: compactTabs ? { marginBottom: 0 } : undefined,
          tabBarItemStyle: compactTabs
            ? { flex: 1, minWidth: 0, maxWidth: 72, paddingHorizontal: 0 }
            : { flex: 1, minWidth: 0, paddingHorizontal: 2 },
          sceneStyle: {
            backgroundColor: colors.background,
            flex: 1,
          },
          tabBarStyle: sideNavActive
            ? { display: "none" }
            : {
                paddingTop: compactTabs ? 6 : 8,
                paddingBottom: bottomPadding,
                paddingHorizontal: compactTabs ? 0 : 4,
                height: tabBarHeight,
                backgroundColor: color.surface,
                borderTopColor: color.border,
                borderTopWidth: 1,
                ...(Platform.OS === "web"
                  ? ({
                      position: "fixed",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      zIndex: 100,
                    } as object)
                  : {}),
              },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "ポスト",
            tabBarAccessibilityLabel: "ポスト — 封筒とレーダー",
            tabBarIcon: ({ color: iconColor }) => <PostTabIcon color={tabIconColor(iconColor)} />,
          }}
        />
        <Tabs.Screen
          name="nearby"
          options={{
            lazy: true,
            title: "みんな",
            tabBarAccessibilityLabel: "みんなの居場所 — 近い順に地図で見る",
            tabBarIcon: ({ color: iconColor }) => (
              <IconSymbol size={26} name="person.2.fill" color={tabIconColor(iconColor)} />
            ),
          }}
        />
        <Tabs.Screen
          name="checkin"
          options={{
            lazy: true,
            title: "現在地",
            tabBarAccessibilityLabel: "現在地 — 今いる場所を記録する",
            tabBarIcon: ({ color: iconColor }) => <CheckinTabIcon color={tabIconColor(iconColor)} />,
          }}
        />
        <Tabs.Screen
          name="zukan"
          options={{
            lazy: true,
            title: "さがす",
            tabBarAccessibilityLabel: "さがす — 属性と都道府県で人を見つける",
            tabBarIcon: ({ color: iconColor }) => (
              <IconSymbol size={26} name="globe.asia.australia.fill" color={tabIconColor(iconColor)} />
            ),
          }}
        />
        <Tabs.Screen
          name="map"
          options={{
            lazy: true,
            title: "軌跡",
            tabBarAccessibilityLabel: "軌跡 — 足あとの地図",
            tabBarIcon: ({ color: iconColor }) => (
              <IconSymbol size={26} name="map.fill" color={tabIconColor(iconColor)} />
            ),
          }}
        />
        <Tabs.Screen
          name="mypage"
          options={{
            lazy: true,
            title: "マイページ",
            tabBarAccessibilityLabel: "マイページ — 設定とアカウント",
            tabBarIcon: ({ color: iconColor }) => (
              <IconSymbol size={26} name="person.crop.circle.fill" color={tabIconColor(iconColor)} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

/**
 * js-tabs の tabBarIcon に来る color は、React Native 0.88 の型では ColorValue（null も含む）。
 * 実際に来るのは上の tabBarActiveTintColor / tabBarInactiveTintColor（文字列）なので、そのまま渡す。
 */
function tabIconColor(c: ColorValue): string {
  return typeof c === "string" ? c : color.textMuted;
}

export default function TabLayout() {
  const { isAuthenticated } = useAuth();

  const chrome = (
    <>
      <WebSideNav />
      {useWebSideNavActive() ? <WebAppFooter /> : null}
    </>
  );

  const body = (
    <View style={{ flex: 1 }}>
      {chrome}
      <TabNav />
    </View>
  );

  if (!isAuthenticated) {
    return body;
  }

  return (
    <Suspense fallback={<View style={{ flex: 1 }} />}>
      <TabAuthenticatedChrome>{body}</TabAuthenticatedChrome>
    </Suspense>
  );
}
