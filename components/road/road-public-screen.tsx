/**
 * /road — ログインしていない人も見られる、道の状況（雪道の渋滞・通行止めなど、直近3時間）の公開ページ（2026-12-22）。
 *
 * きっかけ: 雪道で渋滞したとき Threads で「渋滞 帰れない」「それどこですか？」が話題になった（2026-12-20 りんくさん）。
 * アプリを入れていない人にも「それどこ？」に答える地図をそのまま見せる。
 *
 * - データ: roadReport.recent（公開）。中心から50km・直近3時間・最大200件（制限はサーバーのまま）
 * - ピン: 地図は PrecisionTileMap、ピンと札は road-report-pins（チェックイン後の地図と同じ見た目）
 * - 場所: 報告した足あとの正確な座標をそのまま出す（丸めない・ぼかさない）
 * - 報告した人: API が返さないので出さない（アプリ内は種類だけの記号。詳しい様子は X の投稿で見る設計）
 * - 通報: 1件ごとに「通報」→ 運営の受付（app/support.tsx と同じ連絡先）へ報告番号つきのメール
 * - 投稿: ログインが要る（チェックインした足あとに付ける仕組み）。ゲストには「投稿するにはログイン」
 *
 * ★useToast は使わない（ToastProvider の外でも描画されうる。nearby と同じ理由）。
 */
import { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator, Linking, Platform } from "react-native";
import { useLocalSearchParams } from "expo-router";
import MaterialIcons from "@/lib/icons/material-icons";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { PrecisionTileMap } from "@/components/organisms/precision-tile-map";
import { InlineLoginPrompt } from "@/components/molecules/inline-login-prompt";
import { RoadReportCard } from "@/components/map/road-report-card";
import { ROAD_KIND_ICON, nearestRoadReport, roadKindColor } from "@/components/map/road-report-pins";
import { PUBLIC_ROAD_INFO_LINKS } from "@/components/checkin/checkin-road-share";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { trackFunnel } from "@/lib/funnel-track";
import { getCurrentLocation } from "@/lib/get-current-location";
import { navigate } from "@/lib/navigation/app-routes";
import { openExternalUrl } from "@/lib/navigation/external-links";
import {
  ROAD_DEFAULT_CENTER,
  parseRoadCenterParams,
  roadReportMailto,
  roadViewEntry,
  sortRoadReportsNewest,
  type RoadCenter,
} from "@/lib/road-public";
import {
  ROAD_HASHTAG,
  ROAD_REPORT_KIND_INFO,
  ROAD_REPORT_RADIUS_KM,
  roadReportAgeLabel,
  roadXSearchUrl,
  type RoadReportMarker,
} from "@/modules/encounter/core/road-report";
import appConfig from "@/app.config.json";
import { color, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";

const RETURN_TO = "/road";
const MAP_ZOOM = 12;

/** 約1kmに丸めて問い合わせる（hooks/use-road-reports.ts と同じ。範囲は50kmなので誤差は無視できる） */
function round1km(v: number): number {
  return Math.round(v * 100) / 100;
}

export function RoadPublicScreen() {
  const params = useLocalSearchParams<{ lat?: string; lng?: string; from?: string }>();
  const { isAuthenticated } = useAuth();

  const initial = useMemo<RoadCenter>(() => {
    const fromUrl = parseRoadCenterParams(params);
    return fromUrl ? { ...fromUrl, label: "指定の場所" } : { ...ROAD_DEFAULT_CENTER };
    // 開いたときの URL だけで決める
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [queryCenter, setQueryCenter] = useState<RoadCenter>(initial);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(initial);
  const [zoom, setZoom] = useState(MAP_ZOOM);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RoadReportMarker | null>(null);

  useEffect(() => {
    trackFunnel("road_view", roadViewEntry(params.from));
    // 開いたとき1回だけ数える
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const query = trpc.roadReport.recent.useQuery(
    { lat: round1km(queryCenter.lat), lng: round1km(queryCenter.lng) },
    { refetchInterval: 2 * 60_000, staleTime: 60_000, retry: false },
  );
  const reports = useMemo(() => sortRoadReportsNewest(query.data ?? []), [query.data]);
  const now = Date.now();

  const lookAround = async () => {
    setLocating(true);
    setLocateError(null);
    try {
      const pos = await getCurrentLocation();
      const next = { lat: pos.lat, lng: pos.lng, label: "現在地" };
      setQueryCenter(next);
      setMapCenter(next);
      setSelected(null);
    } catch {
      setLocateError("現在地を取得できませんでした。端末の位置情報の許可を確かめてください。");
    } finally {
      setLocating(false);
    }
  };

  const focus = (report: RoadReportMarker) => {
    setSelected(report);
    setMapCenter({ lat: report.lat, lng: report.lng });
  };

  const report = (r: RoadReportMarker) => {
    void Linking.openURL(roadReportMailto(appConfig.contact.email, r)).catch(() => {});
  };

  return (
    <ScreenContainer containerClassName="bg-background" headerProps={{ showLoginButton: !isAuthenticated }} nativeTitle="道の状況">
      <ScrollView contentContainerStyle={styles.scroll} testID="road-public-screen">
        <View style={styles.page}>
          <Text style={styles.title} accessibilityRole="header">
            道の状況（直近3時間）
          </Text>
          <Text style={styles.lead}>
            みんなが知らせた渋滞・通行止め・凍結を、知らせた場所の正確な位置で地図に出します。
          </Text>

          <View style={styles.centerRow}>
            <Text style={styles.centerText} testID="road-center-label">
              {queryCenter.label}から{ROAD_REPORT_RADIUS_KM}km以内
              {query.isLoading ? "" : `・${reports.length}件`}
            </Text>
            <Pressable
              onPress={() => void lookAround()}
              disabled={locating}
              style={({ pressed }) => [styles.locateBtn, (pressed || locating) && styles.pressed]}
              accessibilityRole="button"
              testID="road-locate"
            >
              <MaterialIcons name="my-location" size={18} color={color.textOnAccent} />
              <Text style={styles.locateText}>{locating ? "現在地を確認中…" : "現在地のまわりを見る"}</Text>
            </Pressable>
          </View>
          {locateError ? <Text style={styles.error}>{locateError}</Text> : null}

          <PrecisionTileMap
            locations={[]}
            customCenter={mapCenter}
            zoom={zoom}
            onZoomChange={setZoom}
            showInfoPanel={false}
            roadReports={reports}
            onRoadReportPress={focus}
            onRoadReportChipPress={() => {
              const nearest = nearestRoadReport(reports, mapCenter);
              if (nearest) focus(nearest);
            }}
          />

          {selected ? (
            <>
              <RoadReportCard report={selected} onClose={() => setSelected(null)} now={now} />
              <Pressable
                onPress={() => report(selected)}
                accessibilityRole="link"
                hitSlop={6}
                style={styles.reportLinkWrap}
                testID="road-selected-report"
              >
                <Text style={styles.reportLink}>この報告を通報する</Text>
              </Pressable>
            </>
          ) : null}

          {query.isLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={color.accentPrimary} />
              <Text style={styles.muted}>読み込み中…</Text>
            </View>
          ) : reports.length === 0 ? (
            <View style={styles.empty} testID="road-empty">
              <Text style={styles.emptyTitle}>この範囲の報告は、直近3時間ありません</Text>
              <Text style={styles.muted}>
                X の #{ROAD_HASHTAG} や、公式の通行規制情報もあわせて確かめてください。
              </Text>
            </View>
          ) : (
            <View style={styles.list} testID="road-list">
              {reports.map((r) => {
                const info = ROAD_REPORT_KIND_INFO[r.kind];
                return (
                  <View key={r.id} style={styles.row}>
                    <Pressable
                      onPress={() => focus(r)}
                      style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`${info.label} ${r.place ?? ""} を地図で見る`}
                    >
                      <View style={[styles.badge, { backgroundColor: roadKindColor(r.kind) }]}>
                        <MaterialIcons name={ROAD_KIND_ICON[r.kind]} size={16} color={color.textWhite} />
                      </View>
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle}>
                          {info.label}
                          <Text style={styles.rowAge}>{`  ${roadReportAgeLabel(r.reportedAt, now)}`}</Text>
                        </Text>
                        {r.place ? <Text style={styles.rowPlace}>{r.place}</Text> : null}
                        <Text style={styles.coords}>
                          {r.lat}, {r.lng}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => report(r)}
                      accessibilityRole="link"
                      accessibilityLabel={`報告番号${r.id}を通報する`}
                      hitSlop={8}
                      style={styles.rowReport}
                      testID={`road-report-${r.id}`}
                    >
                      <Text style={styles.reportLink}>通報</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.post}>
            {isAuthenticated ? (
              <Pressable
                onPress={() => navigate.toCheckinTab()}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
                accessibilityRole="button"
                testID="road-post-checkin"
              >
                <MaterialIcons name="location-on" size={18} color={color.textOnAccent} />
                <Text style={styles.primaryText}>チェックインして道の状況を知らせる</Text>
              </Pressable>
            ) : (
              <InlineLoginPrompt
                headline="投稿するにはログイン"
                returnTo={RETURN_TO}
                benefits={[
                  { icon: "traffic", label: "道の状況" },
                  { icon: "place", label: "足あと" },
                  { icon: "ios-share", label: "X連携" },
                ]}
              />
            )}
            <Text style={styles.safety}>
              運転中は操作しないでください。車が止まっているときか、同乗者が知らせてください。
            </Text>
          </View>

          <View style={styles.links}>
            <Pressable
              onPress={() => void openExternalUrl(roadXSearchUrl(null))}
              accessibilityRole="link"
              hitSlop={6}
            >
              <Text style={styles.link}>X で #{ROAD_HASHTAG} を見る</Text>
            </Pressable>
            {PUBLIC_ROAD_INFO_LINKS.map((l) => (
              <Pressable key={l.url} onPress={() => void openExternalUrl(l.url)} accessibilityRole="link" hitSlop={6}>
                <Text style={styles.link}>{l.label}</Text>
              </Pressable>
            ))}
            <Text style={styles.muted}>
              みんなが知らせた様子です。まちがった報告や迷惑な報告は、各報告の「通報」から運営に知らせてください。
            </Text>
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingVertical: spacing.lg, paddingHorizontal: spacing.md },
  page: { width: "100%", maxWidth: contentMaxWidth.standard, alignSelf: "center", gap: spacing.sm },
  title: { color: color.textPrimary, fontSize: 20, fontWeight: "800" },
  lead: { color: color.textSecondary, fontSize: 14, lineHeight: 21 },
  centerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  centerText: { color: color.textPrimary, fontSize: 14, fontWeight: "700" },
  locateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: borderRadius.md,
    backgroundColor: color.accentPrimary,
  },
  locateText: { color: color.textOnAccent, fontSize: 14, fontWeight: "800" },
  error: { color: color.dangerDark, fontSize: 12 },
  reportLinkWrap: { alignSelf: "flex-end", minHeight: 32, justifyContent: "center" },
  reportLink: { color: color.dangerDark, fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: spacing.md },
  empty: { paddingVertical: spacing.md, gap: 4 },
  emptyTitle: { color: color.textPrimary, fontSize: 15, fontWeight: "800" },
  muted: { color: color.textMuted, fontSize: 12, lineHeight: 18 },
  list: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: borderRadius.md,
    backgroundColor: color.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, minHeight: 44 },
  badge: { width: 30, height: 30, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { color: color.textPrimary, fontSize: 15, fontWeight: "800" },
  rowAge: { color: color.textSecondary, fontSize: 13, fontWeight: "600" },
  rowPlace: { color: color.textSecondary, fontSize: 13, marginTop: 2 },
  coords: { color: color.textMuted, fontSize: 12, fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), marginTop: 2 },
  rowReport: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  post: { marginTop: spacing.md, gap: spacing.sm },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 48,
    borderRadius: borderRadius.md,
    backgroundColor: color.accentPrimary,
    paddingHorizontal: 16,
  },
  primaryText: { color: color.textOnAccent, fontSize: 15, fontWeight: "800" },
  safety: { color: color.textPrimary, fontSize: 12, lineHeight: 18, fontWeight: "700" },
  links: { marginTop: spacing.md, gap: 8 },
  link: { color: color.accentPrimary, fontSize: 13, textDecorationLine: "underline" },
  pressed: { opacity: 0.7 },
});
