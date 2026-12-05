/**
 * 地図の上に重ねる河川カメラのピンと「ライブカメラ N台」の札。
 * PrecisionTileMap の中から呼ぶ（座標→画面の位置は地図と同じ projectPoint で計算する）。
 *
 * 見た目（DESIGN.md）:
 *   足あとのピンは「丸・紺/紫」。カメラは「角丸の四角・ティール（teal400）・白い縁・白いビデオカメラ」にして、
 *   形と色の両方で足あとと見分けられるようにする。押しやすいように hitSlop を広めに取る。
 */
import { Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color } from "@/theme/tokens";
import {
  boxOverlapsRect,
  nearestOf,
  riverCameraChipLabel,
  type MapRect,
  type RiverCameraNear,
} from "@/lib/live-camera/river-camera";

type Pixel = { x: number; y: number };
export type { MapRect };

const PIN = 24;
const HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

type Props = {
  cameras: readonly RiverCameraNear[];
  /** 地図の座標→画面の位置（PrecisionTileMap の projectPoint を渡す） */
  project: (point: { lat: number; lng: number }) => Pixel;
  width: number;
  height: number;
  onPress?: (camera: RiverCameraNear) => void;
  /**
   * 「最新の足あと」の札が占める範囲。ここにかかるピンだけ札より前に出す。
   * 全部のピンを前に出すと、地図の中心にある足あとのピンを覆って押しにくくなるため。
   */
  raiseOver?: MapRect | null;
};

/** 画面内（ピンの大きさ分の余白込み）に入るカメラと、その画面上の位置。札の台数もこれで数える。 */
export function visibleRiverCameras(
  cameras: readonly RiverCameraNear[],
  project: (point: { lat: number; lng: number }) => Pixel,
  width: number,
  height: number,
): { camera: RiverCameraNear; pixel: Pixel }[] {
  return cameras
    .map((camera) => ({ camera, pixel: project(camera) }))
    .filter(({ pixel }) => pixel.x >= -PIN && pixel.x <= width + PIN && pixel.y >= -PIN && pixel.y <= height + PIN);
}

/** ピン（押せる余白込み）が札の範囲にかかるか */
export function pinOverlapsRect(pixel: Pixel, rect: MapRect | null | undefined): boolean {
  return boxOverlapsRect(pixel, PIN / 2 + HIT_SLOP.top, rect);
}

export function RiverCameraPins({ cameras, project, width, height, onPress, raiseOver }: Props) {
  const visible = visibleRiverCameras(cameras, project, width, height);

  return (
    <>
      {visible.map(({ camera, pixel }) => (
        <Pressable
          key={camera.id}
          onPress={onPress ? () => onPress(camera) : undefined}
          disabled={!onPress}
          hitSlop={HIT_SLOP}
          style={({ pressed }) => [
            styles.pin,
            { left: pixel.x - PIN / 2, top: pixel.y - PIN / 2 },
            pinOverlapsRect(pixel, raiseOver) && styles.pinRaised,
            pressed && { opacity: 0.75 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`ライブカメラ ${camera.name}`}
          testID={`river-camera-pin-${camera.id}`}
        >
          <MaterialIcons name="videocam" size={14} color={color.textWhite} />
        </Pressable>
      ))}
    </>
  );
}

/**
 * 地図の右上（ズームの下）の札。押すといちばん近いカメラのシートを開く。
 * 画面内にピンがあれば「ライブカメラ N台」、なければ「最寄りのライブカメラ 356m」。0台なら出さない。
 */
export function RiverCameraCountChip({
  cameras,
  visibleCount,
  onPress,
}: {
  cameras: readonly RiverCameraNear[];
  visibleCount: number;
  onPress?: (camera: RiverCameraNear) => void;
}) {
  const label = riverCameraChipLabel(cameras, visibleCount);
  const nearest = nearestOf(cameras);
  if (!label || !nearest) return null;
  return (
    <Pressable
      onPress={onPress ? () => onPress(nearest) : undefined}
      disabled={!onPress}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [styles.chip, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}。押すと${nearest.name}を開きます`}
      testID="river-camera-count"
    >
      <MaterialIcons name="videocam" size={14} color={color.teal500} />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pin: {
    position: "absolute",
    width: PIN,
    height: PIN,
    borderRadius: 6,
    backgroundColor: color.teal400,
    borderWidth: 2,
    borderColor: color.textWhite,
    alignItems: "center",
    justifyContent: "center",
  },
  // 「最新の足あと」の札（zIndex 5）より前、詳細の吹き出し（zIndex 10）より後ろ
  pinRaised: {
    zIndex: 7,
  },
  chip: {
    position: "absolute",
    right: 12,
    top: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    // 文字の読みやすさのため、札はズーム操作と同じ濃い地。色はアイコンで揃える
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    zIndex: 6,
  },
  chipText: {
    color: color.textWhite,
    fontSize: 11,
    fontWeight: "800",
  },
});
