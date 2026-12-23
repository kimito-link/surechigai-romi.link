/**
 * タブ外ルート用の下のメニュー（Web・iOS・Android 共通）。
 * (tabs) レイアウトと同じ6タブへリンクする。
 *
 * ★2026-12-23: 以前は Web 専用で、アプリのタブ外の画面（相手の軌跡 /u/・県別一覧など）には
 *   下のメニューが1つも無かった（iPhone 1.0.3 で「メニューが無く戻りにくい」）。
 *   ScreenContainer がタブ外の画面に既定で付けるので、新しい画面にも最初から付く。
 */
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { usePathname, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@/lib/icons/material-icons";
import { navigate } from "@/lib/navigation";
import { color } from "@/theme/tokens";
import { TAB_BAR_BODY_HEIGHT } from "@/hooks/use-tab-bar-inset";
import { usePrefetchTab } from "@/hooks/use-tab-prefetch";
import type { TabPrefetchKey } from "@/lib/bootstrap/prefetch-tab-data";

type TabItem = {
  href: Href;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  activePaths: string[];
  prefetchKey: TabPrefetchKey;
};

const TABS: TabItem[] = [
  {
    href: "/(tabs)",
    label: "ポスト",
    icon: "mail",
    activePaths: ["/", "/index"],
    prefetchKey: "post",
  },
  {
    href: "/(tabs)/nearby",
    label: "みんな",
    icon: "groups",
    activePaths: ["/nearby"],
    prefetchKey: "nearby",
  },
  {
    href: "/(tabs)/checkin",
    label: "現在地",
    icon: "location-on",
    activePaths: ["/checkin"],
    prefetchKey: "checkin",
  },
  {
    href: "/(tabs)/zukan",
    label: "さがす",
    icon: "public",
    activePaths: ["/zukan"],
    prefetchKey: "zukan",
  },
  {
    href: "/(tabs)/map",
    label: "軌跡",
    icon: "map",
    activePaths: ["/map"],
    prefetchKey: "map",
  },
  {
    href: "/(tabs)/mypage",
    label: "マイページ",
    icon: "person",
    activePaths: ["/mypage"],
    prefetchKey: "mypage",
  },
];

function isTabActive(pathname: string, tab: TabItem): boolean {
  return tab.activePaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function AppFixedTabBar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const prefetchTab = usePrefetchTab();
  const bottomPad = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);

  return (
    <View
      // role="tab" は tablist の中に無いと ARIA 違反（axe: aria-required-parent）。
      accessibilityRole="tablist"
      style={[
        styles.bar,
        Platform.OS === "web" ? styles.barWebFixed : null,
        {
          paddingBottom: bottomPad,
          height: TAB_BAR_BODY_HEIGHT + bottomPad,
        },
      ]}
    >
      {TABS.map((tab) => {
        const active = isTabActive(pathname, tab);
        const tint = active ? color.accentPrimary : color.textMuted;
        return (
          <Pressable
            key={tab.label}
            onPress={() => navigate.toTabFromStack(tab.href)}
            onPressIn={() => prefetchTab(tab.prefetchKey)}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
          >
            <MaterialIcons name={tab.icon} size={24} color={tint} />
            {/* ★2026-11-13: スマホ幅でもラベルを出す。(tabs) 側のタブバーは常にラベル付きなので、
                タブ外の画面（訪問申告・規約など）だけアイコンのみになり、同じアプリに見えなかった。 */}
            <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Web は画面の下に固定。アプリは画面の一番下に普通に並べる（固定配置は RN に無い）。
  barWebFixed: {
    position: "fixed" as unknown as "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
  },
  bar: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-around",
    paddingTop: 8,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  item: {
    flex: 1,
    minWidth: 0,
    maxWidth: 88,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 0,
    // Apple HIG / DESIGN.md の下限。中身(アイコン+ラベル)だけだと実測 61x24px しか
    // 無く、主要導線なのに押しにくかった（2026-08-19 本番実測・375px幅）。
    // バー本体は 56px あるので 44 を入れても収まる。
    minHeight: 44,
  },
  // ★タブが6つになり、スマホ幅で「マイページ」が切れないよう (tabs) 側と同じく少し詰める
  label: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
});
