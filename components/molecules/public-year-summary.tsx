/**
 * 公開ページ /u/<slug> の「〇〇年の足あと」まとめ（誰でも見られる）。
 *
 * X に流れた /u/<slug> を開いた人に、その人の一年を数字で見せ、
 * 「自分の〇〇年も作る」で /review へ送る（未ログインはログインしてから /review）。
 * 数字は zukan.publicYearSummary が ogp.getTrailBySlug と同じ公開規則で数えたもの。丸めない。
 * 0件・見せられないときは何も出さない。OG 画像は変えない（CLAUDE.md ディレクティブ 0.7）。
 *
 * ★tRPC を呼ぶので、tRPC Provider の内側（ShareLocationScreenInner）でだけ使う。
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { trpc } from "@/lib/trpc";
import { color, contentMaxWidth, palette } from "@/theme/tokens";
import MaterialIcons from "@/lib/icons/material-icons";
import { formatJstMonthDay } from "@/modules/encounter/core/public-year-summary";

type Props = {
  slug: string;
  year: number;
  who: string;
  onCreateOwn: () => void;
};

export function PublicYearSummary({ slug, year, who, onCreateOwn }: Props) {
  const query = trpc.zukan.publicYearSummary.useQuery(
    { slug, year },
    { retry: false, refetchOnWindowFocus: false },
  );
  const summary = query.data?.summary ?? null;
  if (!summary || summary.total === 0) return null;

  const first = formatJstMonthDay(summary.firstAt);
  const last = formatJstMonthDay(summary.lastAt);
  const span = first && last ? (first === last ? first : `${first}〜${last}`) : null;

  return (
    <View style={styles.card} testID="public-year-summary">
      <Text style={styles.title}>
        {who}の{year}年の<Text style={{ color: color.accentOrangeText }}>足あと</Text>
      </Text>
      <View style={styles.statsRow}>
        <Stat value={summary.total} unit="回" />
        <Stat value={summary.prefectureCount} unit="都道府県" />
        <Stat value={summary.municipalityCount} unit="市区町村" />
      </View>
      {span ? <Text style={styles.span}>{span}</Text> : null}
      <Pressable
        onPress={onCreateOwn}
        accessibilityRole="button"
        testID="public-year-summary-cta"
        style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
      >
        <MaterialIcons name="auto-graph" size={18} color={color.textOnAccent} />
        <Text style={styles.ctaText}>自分の{year}年も作る</Text>
      </Pressable>
    </View>
  );
}

function Stat({ value, unit }: { value: number; unit: string }) {
  return (
    <Text style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statUnit}>{unit}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    gap: 8,
    padding: 16,
    marginBottom: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  title: {
    color: color.textPrimary,
    fontSize: 17,
    fontWeight: "800",
  },
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 4,
  },
  stat: {
    color: color.textPrimary,
  },
  statValue: {
    fontSize: 26,
    fontWeight: "900",
    color: palette.kimitoBlue,
  },
  statUnit: {
    fontSize: 13,
    fontWeight: "700",
    color: color.textSecondary,
  },
  span: {
    fontSize: 13,
    color: color.textSecondary,
  },
  cta: {
    marginTop: 4,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 8,
    backgroundColor: palette.kimitoBlue,
  },
  ctaText: {
    color: color.textOnAccent,
    fontSize: 15,
    fontWeight: "800",
  },
});
