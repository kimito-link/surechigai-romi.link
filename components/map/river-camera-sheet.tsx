/**
 * 河川カメラのシート（地図のカメラのピンを押したときに下から出る）。
 *
 * 権利の扱い（docs/live-camera-map-research.md）:
 *   - 国が管理するカメラ: 現在の画像を出典つきで表示する（政府標準利用規約2.0）。
 *     画像は押したときに利用者の端末が1枚だけ直接読む（サーバーで集めない）。5分ごとに URL を変えて古い画像を避ける。
 *   - 自治体などが管理するカメラ: 画像は出さない（管理者の許諾が要る）。「川の防災情報で見る」で公式ページへ。
 * どちらも「近くのライブ映像（YouTube）」を出す（足あとカードと同じ useLiveStream）。
 *
 * 見た目は足あとカード（footprint-sheet.tsx）に揃える。ネストカード禁止のため、シート自体が唯一のカード。
 */
import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { useState } from "react";
import { View, Text, Pressable, StyleSheet, Modal, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, contentMaxWidth, borderRadius, spacing, touchTarget } from "@/theme/tokens";
import { useLiveStream, formatLiveStreamLabel } from "@/hooks/use-live-stream";
import { youtubeLiveSearchUrl } from "@/lib/live-camera/live-camera-links";
import { openExternalUrl } from "@/lib/navigation/external-links";
import {
  buildRiverSourcePage,
  formatDistance,
  riverCameraImageUrl,
  riverImageAttribution,
  type RiverCameraNear,
} from "@/lib/live-camera/river-camera";

type Props = {
  camera: RiverCameraNear | null;
  onClose: () => void;
};

export function RiverCameraSheet({ camera, onClose }: Props) {
  // フックは早期 return より前に呼ぶ（camera が null でも呼び出し回数を変えない）
  const { stream } = useLiveStream(camera?.prefecture, camera?.municipality);
  const [openFailed, setOpenFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  // 画像は 4:3 で幅いっぱいにすると、横長の画面ではシートが画面の上にはみ出して名前が見えなくなる（2026-12-03 実画面）。
  // 高さを画面の約4割までにし、幅もそれに合わせて縮める。
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const imageMaxHeight = Math.round(windowHeight * 0.38);

  if (!camera) return null;

  const sourcePage = buildRiverSourcePage(camera);
  const youtubeUrl = stream?.url ?? youtubeLiveSearchUrl(camera.municipality ?? camera.prefecture);
  const place = [camera.prefecture, camera.municipality].filter(Boolean).join(" ");

  /** 外部リンクを開く。false を握り潰さず画面で伝える（無反応を作らない） */
  const open = async (url: string) => {
    const opened = await openExternalUrl(url);
    setOpenFailed(!opened);
  };

  const close = () => {
    setOpenFailed(false);
    setImageFailed(false);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.overlay} onPress={close}>
        <Pressable style={[styles.sheet, { paddingBottom: spacing.xl + insets.bottom }]} onPress={(e) => e.stopPropagation()} testID="river-camera-sheet">
          <View style={styles.handle} />

          <Text style={styles.title} numberOfLines={2}>
            {camera.name}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>
            {[camera.river, place].filter(Boolean).join("・")}
          </Text>
          <Text style={styles.distance}>
            地図の中心から {formatDistance(camera.distanceM)}・{camera.kind === "cctv" ? "CCTV" : "簡易型"}カメラ
          </Text>

          {/* ★画像が読めないとき（配信元が日本の外や一部の回線からのアクセスを断る、メンテ中など）は
              失敗の文言を見せず、自治体カメラと同じ案内に切り替える。
              2026-12-07 iOS 1.0.2(build 571) が「Unable to load contents」(2.1(a)) で却下された。
              cam.river.go.jp は日本の外からの取得を 403 で断るため、海外の審査員には失敗画面に見える。 */}
          {camera.national && !imageFailed ? (
            <View style={styles.imageBlock}>
              <Image
                source={{ uri: riverCameraImageUrl(camera.id) }}
                style={[styles.image, { maxHeight: imageMaxHeight, maxWidth: (imageMaxHeight * 4) / 3 }]}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
                accessibilityLabel={`${camera.name}の現在の画像`}
                testID="river-camera-image"
              />
              <Text style={styles.attribution} selectable>
                {riverImageAttribution(camera)}
              </Text>
            </View>
          ) : (
            <Text style={styles.note} testID="river-camera-source-note">
              {camera.national
                ? "いまの画像は「川の防災情報」で見られます。"
                : "自治体などが管理するカメラのため、画像は「川の防災情報」で見られます。"}
            </Text>
          )}

          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => void open(sourcePage)}
              style={({ pressed }) => [styles.button, styles.buttonPrimary, pressed && { opacity: 0.75 }]}
              accessibilityRole="link"
              accessibilityLabel={`${camera.name}を川の防災情報で見る`}
              testID="river-camera-source"
            >
              <MaterialIcons name="open-in-new" size={16} color={color.accentPrimary} />
              <Text style={[styles.buttonText, styles.buttonTextPrimary]}>川の防災情報で見る</Text>
            </Pressable>
            {youtubeUrl ? (
              <Pressable
                onPress={() => void open(youtubeUrl)}
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.75 }]}
                accessibilityRole="link"
                accessibilityLabel={stream ? `ライブ配信中: ${stream.title} を見る` : "近くのライブ映像を YouTube で探す"}
                testID="river-camera-youtube"
              >
                <MaterialIcons name={stream ? "sensors" : "live-tv"} size={16} color={color.textSecondary} />
                <Text style={styles.buttonText} numberOfLines={1}>
                  {stream ? formatLiveStreamLabel(stream) : "近くのライブ映像（YouTube）"}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {openFailed ? <Text style={styles.note}>開けませんでした。もう一度お試しください。</Text> : null}

          <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="閉じる">
            <Text style={styles.closeButtonText}>閉じる</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.border,
    marginBottom: spacing.sm,
  },
  title: {
    color: color.textPrimary,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  meta: {
    color: color.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
  distance: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  imageBlock: {
    gap: 4,
  },
  // 川の防災情報の画像は 4:3（640x480 など）
  image: {
    width: "100%",
    alignSelf: "center",
    aspectRatio: 4 / 3,
    borderRadius: borderRadius.md,
    backgroundColor: color.surfaceAlt,
  },
  attribution: {
    color: color.textMuted,
    fontSize: 12,
  },
  note: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceAlt,
    flexShrink: 1,
    minWidth: 0,
  },
  buttonPrimary: {
    borderColor: color.accentPrimary,
  },
  buttonText: {
    color: color.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  buttonTextPrimary: {
    color: color.accentPrimary,
    fontWeight: "800",
  },
  closeButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: touchTarget.minSize,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  closeButtonText: {
    color: color.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
});
