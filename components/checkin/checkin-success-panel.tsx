/**
 * チェックイン成功パネル（docs/uiux-brushup-SPEC.md §2.2/2.5）
 *
 * 「足あとを残しました」+ 記録時刻/市区町村 + 出口2つ（地図で見る / Xでシェア）。
 * ピンフォーカスは有限アニメ（withTiming のみ、withRepeat は使わない）。
 */

import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withSequence, withTiming } from "react-native-reanimated";
import { useEffect, type ReactNode } from "react";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, palette, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { LazyPrecisionTileMap } from "@/lib/lazy-heavy-components";
import type { ShareTarget } from "@/lib/share";
import { MapErrorBoundary } from "@/components/ui/map-error-boundary";
import { NavigateToPlaceButton } from "@/components/molecules/navigate-to-place-button";
import type { TrailPoint } from "@/lib/map/tile-geo";
import { getAccuracyHeadline } from "@/lib/accuracy-copy";
import { navigate } from "@/lib/navigation/app-routes";
import { yearReviewSeasonYear } from "@/modules/encounter/core/year-review-season";

type CheckinSuccessPanelProps = {
  mapPoint: TrailPoint;
  mapCenter: { lat: number; lng: number };
  mapHeight: number;
  mapWidth: number;
  accuracyM: number | null;
  placeLabel: string | null;
  /**
   * 通りの名前（2026-12-29）。OSM に登録された道路名だけ。null/未指定なら出さない（作らない）。
   * 地図の出典表示（© OpenStreetMap）は地図の右下に既にある。
   */
  streetName?: string | null;
  recordedAtLabel: string;
  newEncounterCount: number;
  userImageUrl?: string;
  onViewMap: () => void;
  /** 地図の上に出す「もう一度チェックイン」（2026-12-21 りんくさん: 上の方にも欲しい） */
  onRecheck?: () => void;
  recheckDisabled?: boolean;
  /** 共有先を渡す。既定は X（省略時の互換のため）。 */
  onShare: (target?: ShareTarget) => void;
  /** X ボタンの文言（初めてのチェックインは「参加をXでシェア」）。省略時は「Xでシェア」 */
  shareLabel?: string;
  /** Instagram 用にリンクをコピー（未指定なら導線を出さない） */
  onCopyInstagram?: () => void;
  isSharing: boolean;
  /** 「X でシェアするとこう見える」プレビュー（シェアボタンの直前に出す） */
  sharePreview?: ReactNode;
};

export function CheckinSuccessPanel({
  mapPoint,
  mapCenter,
  mapHeight,
  mapWidth,
  accuracyM,
  placeLabel,
  streetName = null,
  recordedAtLabel,
  newEncounterCount,
  userImageUrl,
  onViewMap,
  onRecheck,
  recheckDisabled = false,
  onShare,
  shareLabel = "Xでシェア",
  onCopyInstagram,
  isSharing,
  sharePreview,
}: CheckinSuccessPanelProps) {
  const focusScale = useSharedValue(0.9);

  useEffect(() => {
    // 有限アニメ1回のみ（withRepeat は使わない — 地雷2の予算内）
    focusScale.value = withSequence(
      withTiming(1.08, { duration: 220 }),
      withTiming(1, { duration: 160 }),
    );
  }, [focusScale]);

  const focusStyle = useAnimatedStyle(() => ({
    transform: [{ scale: focusScale.value }],
  }));

  // 年末（12/1〜1/15）だけ「〇〇年の足あと」への小さな入口を出す。1月前半は前の年
  const seasonYear = yearReviewSeasonYear();

  const coordText =
    Number.isFinite(mapPoint.lat) && Number.isFinite(mapPoint.lng)
      ? `${mapPoint.lat.toFixed(5)}, ${mapPoint.lng.toFixed(5)}`
      : null;

  return (
    <View style={styles.panel}>
      <View style={styles.banner}>
        <View style={styles.bannerPill}>
          <MaterialIcons name="check-circle" size={18} color={palette.kimitoBlue} />
          <Text style={styles.bannerText}>足あとを残しました</Text>
        </View>
      </View>

      {onRecheck ? (
        <Pressable
          onPress={onRecheck}
          disabled={recheckDisabled}
          style={({ pressed }) => [
            styles.recheckTop,
            recheckDisabled && { opacity: 0.55 },
            pressed && !recheckDisabled && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="もう一度チェックイン"
          testID="checkin-recheck-top-button"
        >
          <MaterialIcons name="refresh" size={18} color={color.textWhite} />
          <Text style={styles.recheckTopText}>もう一度チェックイン</Text>
        </Pressable>
      ) : null}

      <Animated.View style={[styles.mapWrap, focusStyle]}>
        <MapErrorBoundary mapType="heatmap" height={mapHeight}>
          <LazyPrecisionTileMap
            locations={[mapPoint]}
            customCenter={mapCenter}
            zoom={17}
            showInfoPanel={false}
            height={mapHeight}
            width={mapWidth}
            markerSize={28}
            containerStyle={styles.mapInner}
            userImageUrl={userImageUrl}
          />
        </MapErrorBoundary>
      </Animated.View>

      {streetName ? (
        <View style={styles.streetRow} testID="checkin-street-name">
          <Text style={styles.streetTag}>通り</Text>
          <Text style={styles.streetName} numberOfLines={1}>
            {streetName}
          </Text>
        </View>
      ) : null}
      {placeLabel ? (
        <Text style={styles.placeLabel} numberOfLines={2}>
          {placeLabel}
        </Text>
      ) : null}
      <Text style={styles.metaLine}>
        {recordedAtLabel} · {getAccuracyHeadline(accuracyM)}
      </Text>
      {coordText ? (
        <View style={styles.coordBadge}>
          <MaterialIcons name="my-location" size={13} color={palette.kimitoBlue} />
          <Text style={styles.coordText}>{coordText}</Text>
        </View>
      ) : null}

      {newEncounterCount > 0 ? (
        <Text style={styles.encounterLine}>{newEncounterCount}件のすれ違いが届きました！</Text>
      ) : (
        <Text style={styles.encounterLine}>まだ誰も… あなたの軌跡が誰かの封筒になります</Text>
      )}

      {sharePreview}

      <View style={styles.exitRow}>
        <Pressable
          onPress={onViewMap}
          style={({ pressed }) => [styles.exitButtonPrimary, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="地図で見る"
        >
          <MaterialIcons name="map" size={18} color={color.textWhite} />
          <Text style={styles.exitButtonPrimaryText}>地図で見る</Text>
        </Pressable>
        <Pressable
          onPress={() => onShare("x")}
          disabled={isSharing}
          style={({ pressed }) => [
            styles.exitButtonSecondary,
            pressed && !isSharing && { opacity: 0.85 },
            isSharing && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={shareLabel}
          testID="checkin-share-button"
        >
          <MaterialIcons name="ios-share" size={18} color={color.textPrimary} />
          <Text style={styles.exitButtonSecondaryText}>
            {isSharing ? "準備中…" : shareLabel}
          </Text>
        </Pressable>
      </View>

      {/* Threads にも同じ足あとを流せる。横に3つ並べるとモバイルで文字が潰れるため下段に置く
          （DESIGN.md「文字がボタンからはみ出さないことを最優先」）。 */}
      <Pressable
        onPress={() => onShare("threads")}
        disabled={isSharing}
        style={({ pressed }) => [
          styles.threadsButton,
          pressed && !isSharing && { opacity: 0.85 },
          isSharing && { opacity: 0.6 },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Threadsでシェア"
        testID="checkin-share-threads-button"
      >
        <Text style={styles.threadsButtonText}>
          {isSharing ? "準備中…" : "Threadsでシェア"}
        </Text>
      </Pressable>

      {/* Instagram は Web Intent が無く、本文のURLもリンクにならない仕様なので
          ワンタップ投稿は作れない。リンクをコピーして手貼りしてもらう。
          主従を保つため X > Threads より更に控えめな見た目にする。 */}
      {onCopyInstagram ? (
        <Pressable
          onPress={onCopyInstagram}
          disabled={isSharing}
          style={({ pressed }) => [
            styles.instagramCopy,
            pressed && !isSharing && { opacity: 0.7 },
            isSharing && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Instagram用にリンクをコピー"
          testID="checkin-copy-instagram-button"
        >
          <Text style={styles.instagramCopyText}>Instagram用にリンクをコピー</Text>
        </Pressable>
      ) : null}

      {seasonYear !== null ? (
        <Pressable
          onPress={() => navigate.toReview("season_checkin", seasonYear)}
          style={({ pressed }) => [styles.yearReviewLink, pressed && { opacity: 0.7 }]}
          accessibilityRole="link"
          accessibilityLabel={`${seasonYear}年の足あとを見る`}
          testID="checkin-year-review-link"
        >
          <MaterialIcons name="auto-graph" size={16} color={color.accentOrangeText} />
          <Text style={styles.yearReviewLinkText}>{seasonYear}年の足あとを見る</Text>
          <MaterialIcons name="chevron-right" size={18} color={color.textMuted} />
        </Pressable>
      ) : null}

      <NavigateToPlaceButton
        lat={mapPoint.lat}
        lng={mapPoint.lng}
        placeLabel={placeLabel ?? undefined}
        label="この場所へ向かう"
        fullWidth
        testID="checkin-success-navigate-button"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  yearReviewLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
  },
  yearReviewLinkText: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  panel: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  banner: {
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  recheckTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    // 浮きボタン・CheckinCtaButton と同じ橙。紺の「地図で見る」と見分けがつくように
    backgroundColor: palette.kimitoOrange,
  },
  recheckTopText: {
    color: color.textWhite,
    fontSize: 15,
    fontWeight: "800",
  },
  bannerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: borderRadius.md,
    backgroundColor: palette.kimitoBlueSoft,
  },
  bannerText: {
    color: color.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  mapWrap: {
    width: "100%",
    alignItems: "center",
  },
  mapInner: {
    borderRadius: borderRadius.md,
    width: "100%",
  },
  streetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    maxWidth: "100%",
  },
  streetTag: {
    color: color.textOnAccent,
    backgroundColor: palette.kimitoBlue,
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden",
  },
  streetName: {
    color: color.textPrimary,
    fontSize: 24,
    fontWeight: "800",
    flexShrink: 1,
  },
  placeLabel: {
    color: color.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  metaLine: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  coordBadge: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.md,
    backgroundColor: palette.kimitoBg,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
  },
  coordText: {
    color: color.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  encounterLine: {
    color: color.textSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },
  exitRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  exitButtonPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: 48,
    borderRadius: borderRadius.md,
    backgroundColor: color.accentIndigo,
  },
  exitButtonPrimaryText: {
    color: color.textWhite,
    fontSize: 15,
    fontWeight: "800",
  },
  // Threads 用。X ボタン（枠線）より一段控えめにして主従を保つ。
  threadsButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    marginTop: spacing.xs,
  },
  threadsButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: color.textSecondary,
  },
  // X > Threads > Instagram の主従。枠線を持たせずテキストリンク風に留める
  instagramCopy: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  instagramCopyText: {
    fontSize: 13,
    fontWeight: "600",
    color: color.textMuted,
  },
  exitButtonSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: 48,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  exitButtonSecondaryText: {
    color: color.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
});
