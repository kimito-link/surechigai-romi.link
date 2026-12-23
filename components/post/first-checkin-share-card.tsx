/**
 * 初めての人向け「現在地を登録してシェア」（2026-12-23 りんくさん
 * 「アプリに入ったとき初めの画面で早速現在地を登録してシェアさせて欲しい。
 *  『すれ違い通信参加したよ！』という文章付きで」）。
 * 表記はアプリ名に合わせて「すれ違ひ」にそろえた（同日りんくさん了承）。
 *
 * - まだ足あとが1件も無い人のホーム最上部にだけ出す（使っている人には出さない）。
 * - 押すと現在地タブへ移ってそのまま測位・記録（`start`）。`join=1` で、
 *   シェアの本文が「すれ違ひ通信参加したよ！」になる（受け側は checkin-authenticated-screen.tsx）。
 *   アプリは記録できたらそのまま X の下書きを開く。Web は完了画面の「参加をXでシェア」を押す。
 * - 記録は本人がこのボタンを押したときだけ（iOS 審査の「手動チェックインのみ」）。
 * - X の画像は通常どおり地図カード（CLAUDE.md 0.7）。本文だけ変わる。
 */
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import MaterialIcons from "@/lib/icons/material-icons";
import { JOIN_SHARE_TEXT } from "@/lib/share";
import { color, palette } from "@/theme/tokens";

/** 足あとがまだ無い人にだけ出す。読み込み中（undefined）は出さない */
export function shouldShowFirstCheckinShare(
  trail: { locations: readonly unknown[] } | null | undefined,
): boolean {
  return !!trail && trail.locations.length === 0;
}

export function FirstCheckinShareCard() {
  const handlePress = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    router.navigate({
      pathname: "/(tabs)/checkin",
      params: { start: String(Date.now()), join: "1" },
    } as never);
  };

  return (
    <View style={styles.card} testID="first-checkin-share-card">
      <View style={styles.titleRow}>
        <MaterialIcons name="my-location" size={22} color={palette.kimitoBlue} />
        <Text style={styles.title}>現在地を登録して参加をシェア</Text>
      </View>
      <Text style={styles.body}>
        今いる場所を足あとに残し、地図カード付きの X の下書きにつなげます。
      </Text>
      <View style={styles.draft}>
        <Text style={styles.draftLabel}>下書きの文</Text>
        <Text style={styles.draftText}>{JOIN_SHARE_TEXT}</Text>
      </View>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel="現在地を登録してシェア"
        testID="first-checkin-share-button"
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <MaterialIcons name="ios-share" size={18} color={palette.white} />
        <Text style={styles.buttonText}>現在地を登録してシェア</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 12,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 8,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    flex: 1,
    color: color.textPrimary,
    fontSize: 17,
    fontWeight: "800",
    lineHeight: 24,
  },
  body: {
    color: color.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  draft: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
    backgroundColor: color.bg,
    gap: 2,
  },
  draftLabel: {
    color: color.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  draftText: {
    color: color.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: palette.kimitoOrange,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonText: {
    color: palette.white,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 22,
  },
});
