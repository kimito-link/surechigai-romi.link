/**
 * 地図の上に重ねる河川カメラのピンと「ライブカメラ N台」の札。
 * PrecisionTileMap の中から呼ぶ（座標→画面の位置は地図と同じ projectPoint で計算する）。
 *
 * 見た目（DESIGN.md）:
 *   足あとのピンは「丸・紺/紫」。カメラは「角丸の四角・ティール（teal400）・白い縁・白いビデオカメラ」にして、
 *   形と色の両方で足あとと見分けられるようにする。押しやすいように hitSlop を広めに取る。
 */
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color } from "@/theme/tokens";
import type { RiverCameraNear } from "@/lib/live-camera/river-camera";

type Pixel = { x: number; y: number };

const PIN = 24;
const HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

type Props = {
  cameras: readonly RiverCameraNear[];
  /** 地図の座標→画面の位置（PrecisionTileMap の projectPoint を渡す） */
  project: (point: { lat: number; lng: number }) => Pixel;
  width: number;
  height: number;
  onPress?: (camera: RiverCameraNear) => void;
};

export function RiverCameraPins({ cameras, project, width, height, onPress }: Props) {
  const visible = cameras
    .map((camera) => ({ camera, pixel: project(camera) }))
    .filter(({ pixel }) => pixel.x >= -PIN && pixel.x <= width + PIN && pixel.y >= -PIN && pixel.y <= height + PIN);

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

/** 地図の右上（ズームの下）に出す「ライブカメラ N台」。0台なら出さない。 */
export function RiverCameraCountChip({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View pointerEvents="none" style={styles.chip} testID="river-camera-count">
      <MaterialIcons name="videocam" size={14} color={color.teal500} />
      <Text style={styles.chipText}>ライブカメラ {count}台</Text>
    </View>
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
