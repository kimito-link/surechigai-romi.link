import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import {
  KIMITO_FOLLOWERS_CHIP,
  KIMITO_FOLLOWERS_LABEL,
  formatKimitoFollowers,
} from "@/lib/kimito-followers";
import { color, palette } from "@/theme/tokens";
import { FOLLOWERS_UNKNOWN_LABEL, hasFollowers } from "@/lib/x/person-link";

/**
 * X のフォロワー数の札。kimito.link の公開ページの札と同じ形（丸い札・太字の数字 → 右に「フォロワー」）。
 * 形・呼び名・明るい地の色は本家の正本（lib/kimito-followers.ts ← 本家 shared/kimito-hub/）から取る。
 * ここで形や呼び名を書き換えない（アプリごとに見た目が割れる）。
 *
 * - onDark: 濃い地の上に置くとき（白い半透明の札・白い文字）。
 * - compact: ヘッダーなど狭い場所（文字と余白を一回り小さく。形は同じ）。
 * - count が取れていない（null・負・NaN）ときは同じ形で「フォロワー未取得」（人の表示ルール 2026-12-23。数を作らない・欄を消さない）。
 */
type FollowersChipProps = {
  count: number | null | undefined;
  onDark?: boolean;
  compact?: boolean;
  style?: ViewStyle;
};

export function FollowersChip({ count, onDark = false, compact = false, style }: FollowersChipProps) {
  if (!hasFollowers(count)) {
    return (
      <View
        testID="followers-chip"
        accessible
        accessibilityLabel={FOLLOWERS_UNKNOWN_LABEL}
        style={[styles.chip, compact && styles.chipCompact, onDark && styles.chipOnDark, style]}
      >
        <Text
          style={[styles.label, compact && styles.labelCompact, onDark && styles.textOnDark]}
          numberOfLines={1}
        >
          {FOLLOWERS_UNKNOWN_LABEL}
        </Text>
      </View>
    );
  }
  const value = formatKimitoFollowers(count);
  return (
    <View
      testID="followers-chip"
      accessible
      accessibilityLabel={`${KIMITO_FOLLOWERS_LABEL} ${value}`}
      style={[styles.chip, compact && styles.chipCompact, onDark && styles.chipOnDark, style]}
    >
      <Text
        style={[styles.value, compact && styles.valueCompact, onDark && styles.textOnDark]}
        numberOfLines={1}
      >
        {value}
      </Text>
      <Text
        style={[styles.label, compact && styles.labelCompact, onDark && styles.textOnDark]}
        numberOfLines={1}
      >
        {KIMITO_FOLLOWERS_LABEL}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "baseline",
    flexShrink: 0,
    gap: KIMITO_FOLLOWERS_CHIP.gap,
    borderRadius: KIMITO_FOLLOWERS_CHIP.borderRadius,
    borderWidth: KIMITO_FOLLOWERS_CHIP.borderWidth,
    paddingHorizontal: KIMITO_FOLLOWERS_CHIP.paddingHorizontal,
    paddingVertical: KIMITO_FOLLOWERS_CHIP.paddingVertical,
    backgroundColor: KIMITO_FOLLOWERS_CHIP.light.background,
    borderColor: KIMITO_FOLLOWERS_CHIP.light.border,
  },
  chipCompact: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipOnDark: {
    // 白の半透明（18%・45%）。濃い地に白い札の枠だけが見えるくらい。
    backgroundColor: `${palette.white}2E`,
    borderColor: `${palette.white}73`,
  },
  value: {
    fontSize: KIMITO_FOLLOWERS_CHIP.valueFontSize,
    fontWeight: KIMITO_FOLLOWERS_CHIP.valueFontWeight,
    color: KIMITO_FOLLOWERS_CHIP.light.value,
    fontVariant: ["tabular-nums"],
  },
  valueCompact: {
    fontSize: 12,
  },
  label: {
    fontSize: KIMITO_FOLLOWERS_CHIP.labelFontSize,
    color: KIMITO_FOLLOWERS_CHIP.light.label,
  },
  labelCompact: {
    fontSize: 10,
  },
  textOnDark: {
    color: color.textWhite,
  },
});
