/**
 * チェックイン完了後の「道の状況をみんなに知らせる」欄（2026-12-20 りんくさん）。
 *
 * 雪道で渋滞したとき、Threads で「渋滞 帰れない」「それどこですか？」が話題になったのがきっかけ。
 * 1タップで (1) 地図に直近3時間だけピンが出る（roadReport.create）、(2) X の下書きが開く。
 *
 * ★X のカードはいつもの地図カード（/s/<id>）。本文だけ道の状況向け（lib/share.ts の kind="road"）。
 *   グルメ欄（checkin-food-share.tsx）と同じ作り。場所はぼかさない（CLAUDE.md 0.7・設計原則1）。
 * ★見つけやすさ（2026-12-02「ぱっと見て分からない機能は無いのと同じ」）: 見出しつきの独立した欄。
 * ★運転中の操作は道路交通法違反（71条5号の5。タイヤが完全に止まっていれば対象外だが、
 *   渋滞のじわ進み中は違反になりうる）。欄の中で「止まっているときか、同乗者が」と書き添える。
 * ★Anti-Slop（DESIGN.md）: 見出し・ボタンに絵文字を使わずアイコンで示す（絵文字は X の本文だけ）。
 */
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { openExternalUrl } from "@/lib/navigation/external-links";
import {
  ROAD_HASHTAG,
  ROAD_REPORT_KINDS,
  ROAD_REPORT_KIND_INFO,
  roadXSearchUrl,
  type RoadReportKind,
} from "@/modules/encounter/core/road-report";

type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

const KIND_ICON: Record<RoadReportKind, IconName> = {
  jam: "traffic",
  closed: "block",
  icy: "ac-unit",
  stuck: "warning",
  clear: "check-circle",
};

/** 公的な道路情報（第1弾はリンクだけ。道路カメラは事務所ごとに利用条件が違うので載せない） */
export const PUBLIC_ROAD_INFO_LINKS = [
  { label: "国道・県道の通行規制（国交省）", url: "https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/" },
  { label: "高速道路の渋滞・通行止め（ドラとら）", url: "https://www.drivetraffic.jp/" },
] as const;

type Props = {
  placeLabel: string | null;
  /** 押した種類を地図に記録し、X の下書きを開く */
  onReport: (kind: RoadReportKind) => void;
  isSharing: boolean;
  /** このチェックインで送った種類（押した後の表示用） */
  reportedKind: RoadReportKind | null;
  testID?: string;
};

export function CheckinRoadShare({
  placeLabel,
  onReport,
  isSharing,
  reportedKind,
  testID = "checkin-road-share",
}: Props) {
  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.headingRow}>
        <View style={styles.icon}>
          <MaterialIcons name="traffic" size={16} color={color.textOnAccent} />
        </View>
        <Text style={styles.heading}>道の状況をみんなに知らせる</Text>
      </View>
      <Text style={styles.lead}>
        押すと、この場所に3時間だけ地図のピンが立ち、X の下書きが地図カードつきで開きます。雪道の渋滞や通行止めの「それどこ？」に答えられます。
      </Text>
      <Text style={styles.safety} testID={`${testID}-safety`}>
        運転中は操作しないでください。車が止まっているときか、同乗者が押してください。
      </Text>

      <View style={styles.kinds}>
        {ROAD_REPORT_KINDS.map((kind) => {
          const info = ROAD_REPORT_KIND_INFO[kind];
          const selected = reportedKind === kind;
          return (
            <Pressable
              key={kind}
              onPress={() => onReport(kind)}
              disabled={isSharing}
              style={({ pressed }) => [
                styles.kind,
                selected && styles.kindSelected,
                (pressed || isSharing) && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: isSharing }}
              accessibilityLabel={`${info.label}を知らせる`}
              testID={`${testID}-${kind}`}
            >
              <MaterialIcons
                name={KIND_ICON[kind]}
                size={18}
                color={selected ? color.textOnAccent : color.accentOrangeText}
              />
              <Text style={[styles.kindText, selected && styles.kindTextSelected]}>{info.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {reportedKind ? (
        <Text style={styles.done} testID={`${testID}-done`}>
          「{ROAD_REPORT_KIND_INFO[reportedKind].label}」を地図に出しました（3時間で地図から消えます）。押し直すと変えられます。
        </Text>
      ) : null}
      {isSharing ? <Text style={styles.example}>投稿画面を準備中…</Text> : null}

      <Pressable
        onPress={() => void openExternalUrl(roadXSearchUrl(placeLabel))}
        style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
        accessibilityRole="link"
        testID={`${testID}-x-search`}
      >
        <Text style={styles.ghostText}>X でみんなの道の状況を見る（#{ROAD_HASHTAG}）</Text>
      </Pressable>

      <View style={styles.links}>
        {PUBLIC_ROAD_INFO_LINKS.map((l) => (
          <Pressable
            key={l.url}
            onPress={() => void openExternalUrl(l.url)}
            accessibilityRole="link"
            hitSlop={6}
          >
            <Text style={styles.linkText}>{l.label}</Text>
          </Pressable>
        ))}
      </View>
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
    backgroundColor: color.accentOrangeText,
  },
  heading: { flex: 1, color: color.textPrimary, fontSize: 16, fontWeight: "800" },
  lead: { color: color.textSecondary, fontSize: 13, lineHeight: 19 },
  safety: { color: color.textPrimary, fontSize: 12, lineHeight: 18, fontWeight: "700" },
  kinds: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kind: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.accentOrangeText,
    backgroundColor: color.surface,
  },
  kindSelected: { backgroundColor: color.accentOrangeText },
  kindText: { color: color.accentOrangeText, fontSize: 15, fontWeight: "800" },
  kindTextSelected: { color: color.textOnAccent },
  done: { color: color.textSecondary, fontSize: 12, lineHeight: 18 },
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
  ghostText: { color: color.accentPrimary, fontSize: 14, fontWeight: "700", textAlign: "center" },
  links: { gap: 6 },
  linkText: { color: color.accentPrimary, fontSize: 12, textDecorationLine: "underline" },
  pressed: { opacity: 0.7 },
});
