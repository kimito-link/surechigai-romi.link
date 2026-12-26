/**
 * 地図のすぐ下に出す「道の状況」1件のカード（ピンや札を押したとき）。2026-12-20
 *
 * 出すのは 種類・何分前・場所 と、X で同じ場所の #すれ違ひ渋滞 を探すボタン。
 * ★報告した人の名前は出さない（アプリ内は種類だけの記号。人柄や詳しい様子は X の投稿で見る設計）。
 */
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { openExternalUrl } from "@/lib/navigation/external-links";
import {
  ROAD_REPORT_KIND_INFO,
  roadReportAgeLabel,
  roadXSearchUrl,
  type RoadReportMarker,
} from "@/modules/encounter/core/road-report";
import { ROAD_KIND_ICON, roadKindColor } from "@/components/map/road-report-pins";

type Props = {
  report: RoadReportMarker;
  onClose: () => void;
  now?: number;
};

export function RoadReportCard({ report, onClose, now = Date.now() }: Props) {
  const info = ROAD_REPORT_KIND_INFO[report.kind];
  const age = roadReportAgeLabel(report.reportedAt, now);
  return (
    <View style={styles.card} testID="road-report-card">
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: roadKindColor(report.kind) }]}>
          <MaterialIcons name={ROAD_KIND_ICON[report.kind]} size={16} color={color.textWhite} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>
            {info.label}
            <Text style={styles.age}>{`  ${age}${report.isSelf ? "（あなた）" : ""}`}</Text>
          </Text>
          {report.place ? <Text style={styles.place}>{report.place}</Text> : null}
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="閉じる">
          <MaterialIcons name="close" size={20} color={color.textSecondary} />
        </Pressable>
      </View>
      <Pressable
        onPress={() => void openExternalUrl(roadXSearchUrl(report.place))}
        style={({ pressed }) => [styles.ghost, pressed && { opacity: 0.7 }]}
        accessibilityRole="link"
        testID="road-report-card-x"
      >
        <Text style={styles.ghostText}>X でこの辺りの道の状況を見る</Text>
      </Pressable>
      <Text style={styles.note}>みんなが知らせた直近3時間の様子です。公式の通行規制情報もあわせて確かめてください。</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  badge: { width: 30, height: 30, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  body: { flex: 1 },
  title: { color: color.textPrimary, fontSize: 16, fontWeight: "800" },
  age: { color: color.textSecondary, fontSize: 13, fontWeight: "600" },
  place: { color: color.textSecondary, fontSize: 13, marginTop: 2 },
  ghost: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    paddingHorizontal: 14,
  },
  ghostText: { color: color.accentPrimary, fontSize: 14, fontWeight: "700" },
  note: { color: color.textMuted, fontSize: 12, lineHeight: 16 },
});
