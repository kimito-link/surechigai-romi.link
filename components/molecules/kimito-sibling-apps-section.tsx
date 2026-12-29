/**
 * 「kimito.link のほかのアプリ」— 姉妹アプリへの入口（2026-12-24 りんく「全部のアプリに、いろんなアプリに行ける導線を」）。
 *
 * 名簿と行き先の決め方は lib/kimito-sibling-apps-list.ts（本家 shared/kimito-hub の写し・自動同期）。
 * - アプリの中: その OS のストアのページを開く（iOS で Google Play は出さない）。
 * - Web: そのサービスの Web 版を開く。ストアのボタンは端末に合わせる（PC は両方）。
 * ログインしていなくても出す。価格・購入の言葉は出さない。
 */
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useUserAgent } from "@/hooks/use-user-agent";
import { color } from "@/theme/tokens";
import {
  KIMITO_SIBLING_APPS_TITLE,
  resolveKimitoSiblingApps,
  type KimitoPlatform,
} from "@/lib/kimito-sibling-apps-list";

function currentPlatform(): KimitoPlatform {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
}

export function KimitoSiblingAppsSection() {
  // ★描画中に navigator を直接読まない（Web の書き出しと食い違って #418。hooks/use-user-agent.ts）
  const userAgent = useUserAgent();
  const items = resolveKimitoSiblingApps("surechigai", currentPlatform(), userAgent);
  if (items.length === 0) return null;
  return (
    <View style={styles.box} accessibilityLabel={KIMITO_SIBLING_APPS_TITLE} testID="kimito-sibling-apps">
      <Text style={styles.title} accessibilityRole="header">
        {KIMITO_SIBLING_APPS_TITLE}
      </Text>
      {items.map((item, i) => (
        <View key={item.key} style={[styles.row, i > 0 && styles.rowBorder]}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={item.opensStore ? `${item.name}を${item.stores[0]?.label}でひらく` : `${item.name}をひらく`}
            onPress={() => void Linking.openURL(item.href)}
            style={({ pressed }) => [styles.main, pressed && styles.pressed]}
            testID={`kimito-sibling-app-${item.key}`}
          >
            <Image source={{ uri: item.iconUrl }} style={styles.icon} contentFit="cover" accessibilityIgnoresInvertColors />
            <View style={styles.text}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.tagline} numberOfLines={2}>
                {item.tagline}
              </Text>
            </View>
          </Pressable>
          <View style={styles.stores}>
            {item.stores.map((s) => (
              <Pressable
                key={s.store}
                accessibilityRole="link"
                accessibilityLabel={`${item.name}を${s.label}でひらく`}
                onPress={() => void Linking.openURL(s.href)}
                style={({ pressed }) => [styles.store, pressed && styles.pressed]}
              >
                <Text style={styles.storeText}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: color.surface,
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  title: {
    color: color.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  main: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  pressed: { opacity: 0.7 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
  },
  text: { flex: 1, minWidth: 0 },
  name: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  tagline: {
    color: color.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  stores: { gap: 6 },
  store: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    backgroundColor: color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  storeText: {
    color: color.accentPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
});
