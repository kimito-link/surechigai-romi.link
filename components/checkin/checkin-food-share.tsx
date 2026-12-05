/**
 * チェックイン完了後の「ここでおいしいもの食べた？」欄（2026-12-04 りんくさん）。
 *
 * 食べたお店を X にシェアする導線。投稿はすべて X で完結させ、アプリ内に投稿欄は作らない
 * （CLAUDE.md 設計原則4・りんくさん「もちろんXで完結」）。
 *
 * ★リンクはいつもと同じ /s/<id>。X のカードは地図全面＋ピン＋「〇〇にいるよ」のまま
 *   （CLAUDE.md ディレクティブ 0.7。グルメ用に別デザインを作らない・場所をぼかさない）。
 *   変えるのは本文だけ（lib/share.ts の buildFoodShareText）。店名・写真・感想は X の下書きで足す。
 * ★見つけやすさ（2026-12-02「ぱっと見て分からない機能は無いのと同じ」）: 乗りもの・トイレ欄の
 *   ボタン群に埋めず、見出しつきの独立した欄にする。お店探し（Google マップ）も同じ欄に置く。
 */
import { View, Text, Pressable, StyleSheet } from "react-native";
import { color, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { googleMapsNearbyUrl } from "@/lib/nearby-ride/types";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { FOOD_HASHTAG } from "@/lib/share";

type Props = {
  lat: number;
  lng: number;
  placeLabel: string | null;
  /** X の下書きを開く（凍結カードの /s/<id> つき） */
  onShare: () => void;
  isSharing: boolean;
  testID?: string;
};

export function CheckinFoodShare({
  lat,
  lng,
  placeLabel,
  onShare,
  isSharing,
  testID = "checkin-food-share",
}: Props) {
  const where = placeLabel ? `${placeLabel}で` : "ここで";
  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.headingRow}>
        <View style={styles.icon}>
          <Text style={styles.iconText}>🍴</Text>
        </View>
        <Text style={styles.heading}>ここでおいしいもの食べた？</Text>
      </View>
      <Text style={styles.lead}>
        食べたお店を、この場所の地図カードつきで X にシェアできます。店名や写真は X の投稿画面で足してね。
      </Text>
      <Pressable
        onPress={onShare}
        disabled={isSharing}
        style={({ pressed }) => [styles.primary, (pressed || isSharing) && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="食べたお店を X でシェア"
        testID={`${testID}-x`}
      >
        <Text style={styles.primaryText}>{isSharing ? "投稿画面を準備中…" : "食べたお店を X でシェア"}</Text>
      </Pressable>
      <Text style={styles.example} numberOfLines={2}>
        下書きの例:「{where}おいしいもの食べたよ🍴 お店：」 #{FOOD_HASHTAG}
      </Text>
      <Pressable
        onPress={() => void openExternalUrl(googleMapsNearbyUrl(lat, lng))}
        style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
        accessibilityRole="link"
        testID={`${testID}-google`}
      >
        <Text style={styles.ghostText}>近くのおいしい店を探す（Google マップ）</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    padding: spacing.lg,
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.accentOrange,
  },
  iconText: { fontSize: 14 },
  heading: { flex: 1, color: color.textPrimary, fontSize: 16, fontWeight: "800" },
  lead: { color: color.textSecondary, fontSize: 13, lineHeight: 19 },
  primary: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    borderRadius: borderRadius.md,
    // 白文字のコントラストを取るため濃い橙（accentOrange だと 15px で AA を割る）
    backgroundColor: color.accentOrangeText,
    paddingHorizontal: 14,
  },
  primaryText: { color: color.textOnAccent, fontSize: 15, fontWeight: "800" },
  example: { color: color.textMuted, fontSize: 12 },
  ghost: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    backgroundColor: color.surface,
    paddingHorizontal: 14,
  },
  ghostText: { color: color.accentPrimary, fontSize: 14, fontWeight: "700" },
  pressed: { opacity: 0.7 },
});
