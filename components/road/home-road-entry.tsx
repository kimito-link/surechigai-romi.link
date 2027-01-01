/**
 * ホームから /road（道の状況・直近3時間）への入口（2026-12-22）。ゲスト・ログイン済みの両方のホームに置く。
 *
 * ★自己完結（tRPC を叩かない）。ゲストのホームは tRPC を遅らせて読むので、件数は出さず入口だけにする。
 * ★Anti-Slop（DESIGN.md）: 絵文字を使わずアイコン。枠線1本・角丸8px以下。
 */
import { Pressable, Text, View, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { navigate } from "@/lib/navigation/app-routes";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, borderRadius, contentMaxWidth } from "@/theme/tokens";

export const HOME_ROAD_HREF = "/road?from=home";

export function HomeRoadEntry({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
      <Pressable
        accessibilityRole="link"
        onPress={() => navigate.toRoad("home")}
        accessibilityLabel="道の状況を地図で見る"
        testID="home-road-entry"
        // ★Link asChild だと Web で <a> になり横並び・枠が崩れたので、Pressable＋navigate.toRoad にする
        style={[styles.entry, style]}
      >
        <View style={styles.icon}>
          <MaterialIcons name="traffic" size={18} color={color.textOnAccent} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>道の状況を地図で見る</Text>
          <Text style={styles.sub}>渋滞・通行止め・凍結（直近3時間）。ログインなしで見られます</Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color={color.accentOrangeText} />
      </Pressable>
  );
}

const styles = StyleSheet.create({
  entry: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginVertical: 8,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.accentOrangeText,
    backgroundColor: color.surface,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.accentOrangeText,
  },
  body: { flex: 1, minWidth: 0 },
  title: { color: color.textPrimary, fontSize: 15, fontWeight: "800" },
  sub: { color: color.textSecondary, fontSize: 12, marginTop: 2 },
});
