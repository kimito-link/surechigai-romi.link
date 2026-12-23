/**
 * 忘れ物さがし（app/lost.tsx）への入口。軌跡タブの地図の上に置く。
 * ★「ぱっと見て分からない機能は無いのと同じ」（2026-12-02）: 困ったときに開く軌跡タブに、
 *   何ができるかを一文で出す。
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { navigate } from "@/lib/navigation/app-routes";
import MaterialIcons from "@/lib/icons/material-icons";
import { borderRadius, color, contentMaxWidth, spacing } from "@/theme/tokens";

export function LostEntry({ testID = "lost-entry" }: { testID?: string }) {
  return (
    <Pressable
      onPress={() => navigate.toLost()}
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.75 }]}
      accessibilityRole="link"
      accessibilityLabel="忘れ物さがし。今日の足あとを新しい順にたどる"
      testID={testID}
    >
      <View style={styles.icon}>
        <MaterialIcons name="search" size={18} color={color.textOnAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>忘れ物をした？</Text>
        <Text style={styles.sub}>今日の足あとを新しい順にたどって探せます</Text>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={color.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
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
  title: { fontSize: 15, fontWeight: "800", color: color.textPrimary },
  sub: { fontSize: 12, color: color.textSecondary, marginTop: 1 },
});
