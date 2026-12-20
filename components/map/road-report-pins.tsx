/**
 * 地図の上に重ねる「道の状況」（渋滞・通行止めなど、直近3時間）のピンと「道の状況 N件」の札（2026-12-20）。
 * PrecisionTileMap の中から呼ぶ（座標→画面の位置は地図と同じ projectPoint で計算する）。
 *
 * 見た目（DESIGN.md）:
 *   足あとは「丸・紺/紫」、川カメラは「角丸の四角・ティール」。道の状況は「45度回したひし形・橙（通行止め/立ち往生は赤）」
 *   にして、形と色で見分けられるようにする。古い報告ほど薄く（roadReportOpacity）。
 * ★場所はぼかさない（報告した足あとの正確な座標）。
 */
import { Text, Pressable, StyleSheet, View } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color } from "@/theme/tokens";
import {
  ROAD_REPORT_KIND_INFO,
  distanceKm,
  roadReportOpacity,
  type RoadReportKind,
  type RoadReportMarker,
} from "@/modules/encounter/core/road-report";

type Pixel = { x: number; y: number };
type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

const PIN = 26;
const HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

export const ROAD_KIND_ICON: Record<RoadReportKind, IconName> = {
  jam: "traffic",
  closed: "block",
  icy: "ac-unit",
  stuck: "warning",
  clear: "check-circle",
};

/** 通行止め・立ち往生は赤、流れてるは緑、それ以外は橙 */
export function roadKindColor(kind: RoadReportKind): string {
  if (kind === "closed" || kind === "stuck") return color.dangerDark;
  if (kind === "clear") return color.successDark;
  return color.accentOrangeText;
}

/** 画面内（ピンの大きさ分の余白込み）に入る報告と、その画面上の位置 */
export function visibleRoadReports(
  reports: readonly RoadReportMarker[],
  project: (point: { lat: number; lng: number }) => Pixel,
  width: number,
  height: number,
): { report: RoadReportMarker; pixel: Pixel }[] {
  return reports
    .map((report) => ({ report, pixel: project(report) }))
    .filter(({ pixel }) => pixel.x >= -PIN && pixel.x <= width + PIN && pixel.y >= -PIN && pixel.y <= height + PIN);
}

/** 札の文言。画面内にあれば「道の状況 N件」、無ければ「道の状況 N件（近く50km）」。0件なら null */
export function roadReportChipLabel(total: number, visibleCount: number): string | null {
  if (total <= 0) return null;
  return visibleCount > 0 ? `道の状況 ${visibleCount}件` : `道の状況 ${total}件（近く50km）`;
}

/** 中心にいちばん近い報告（札を押したときに開く） */
export function nearestRoadReport(
  reports: readonly RoadReportMarker[],
  center: { lat: number; lng: number } | null | undefined,
): RoadReportMarker | null {
  if (reports.length === 0) return null;
  if (!center) return reports[0];
  let best = reports[0];
  let bestD = distanceKm(center, best);
  for (const r of reports) {
    const d = distanceKm(center, r);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

type PinsProps = {
  reports: readonly RoadReportMarker[];
  project: (point: { lat: number; lng: number }) => Pixel;
  width: number;
  height: number;
  onPress?: (report: RoadReportMarker) => void;
  now?: number;
};

export function RoadReportPins({ reports, project, width, height, onPress, now = Date.now() }: PinsProps) {
  const visible = visibleRoadReports(reports, project, width, height);
  return (
    <>
      {visible.map(({ report, pixel }) => {
        const opacity = roadReportOpacity(report.reportedAt, now);
        if (opacity <= 0) return null;
        return (
          <Pressable
            key={report.id}
            onPress={onPress ? () => onPress(report) : undefined}
            disabled={!onPress}
            hitSlop={HIT_SLOP}
            style={({ pressed }) => [
              styles.pin,
              {
                left: pixel.x - PIN / 2,
                top: pixel.y - PIN / 2,
                backgroundColor: roadKindColor(report.kind),
                opacity: pressed ? opacity * 0.75 : opacity,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${ROAD_REPORT_KIND_INFO[report.kind].label}${report.place ? ` ${report.place}` : ""}`}
            testID={`road-report-pin-${report.id}`}
          >
            <View style={styles.pinInner}>
              <MaterialIcons name={ROAD_KIND_ICON[report.kind]} size={13} color={color.textWhite} />
            </View>
          </Pressable>
        );
      })}
    </>
  );
}

export function RoadReportCountChip({
  label,
  top,
  onPress,
}: {
  label: string | null;
  top: number;
  onPress?: () => void;
}) {
  if (!label) return null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [styles.chip, { top }, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}。押すといちばん近い報告を開きます`}
      testID="road-report-count"
    >
      <MaterialIcons name="traffic" size={14} color={color.accentOrange} />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pin: {
    position: "absolute",
    width: PIN,
    height: PIN,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: color.textWhite,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "45deg" }],
    zIndex: 6,
  },
  pinInner: { transform: [{ rotate: "-45deg" }] },
  chip: {
    position: "absolute",
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    // 川カメラの札と同じ濃い地（不透明度 72%）。8桁の16進で書く（RN・Web 両対応）
    backgroundColor: "#0F172AB8",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    zIndex: 6,
  },
  chipText: { color: color.textWhite, fontSize: 11, fontWeight: "800" },
});
