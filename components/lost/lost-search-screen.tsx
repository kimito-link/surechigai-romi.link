/**
 * 忘れ物さがし（2026-12-23 りんくさん）。仕様と理由は modules/encounter/core/lost-item.ts の先頭。
 *
 * - 範囲（今日／きのうから／1週間）の足あとを新しい順に並べる
 * - 選んだ足あとを地図の真ん中に出す。「ここは見た」を押すと地図とリストから消え、次の足あとへ進む
 * - 足あとの間が90分以上空いていたら「この間は記録がありません」と知らせる
 * - 「ここで落としました」: その足あとの地図カード（/s/<id>）で X の下書きを開く（本文は駅・交番へ届けてもらう文）
 *
 * ★tRPC フックは認証済み＆tRPC 準備済みのときだけマウントされる（app/lost.tsx）。
 * ★Anti-Slop（DESIGN.md）: 見出し・ボタンに絵文字を使わずアイコンで示す（絵文字は X の本文だけ）。
 */
import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import MaterialIcons from "@/lib/icons/material-icons";
import { trpc } from "@/lib/trpc";
import { navigate } from "@/lib/navigation/app-routes";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { LazyPrecisionTileMap } from "@/lib/lazy-heavy-components";
import { formatPlace } from "@/components/organisms/precision-tile-map";
import type { TrailPoint } from "@/lib/map/tile-geo";
import { useToast } from "@/components/atoms/toast";
import { trackFunnel } from "@/lib/funnel-track";
import {
  closePreparedSharePopup,
  prepareSharePopup,
  shareMyLocation,
  ShareTimeoutError,
  withShareTimeout,
} from "@/lib/share";
import { warmOgImageNow } from "@/hooks/use-warm-og-image";
import { SHARE_CARD_TAKE_TIMEOUT_MS } from "@/hooks/use-prefetched-share-card";
import { loadSeen, saveSeen, type SeenMap } from "@/lib/lost-item-seen";
import {
  LOST_HASHTAG,
  LOST_SEARCH_RANGES,
  LOST_SEARCH_RANGE_LABEL,
  POLICE_LOST_FOUND_URL,
  directionsUrl,
  durationLabel,
  gapBeforeOlder,
  lostTimeLabel,
  nearbySearchUrl,
  pickLostCandidates,
  type LostSearchRange,
} from "@/modules/encounter/core/lost-item";
import { borderRadius, color, spacing } from "@/theme/tokens";

const MAX_WIDTH = 560;

export function LostSearchScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const mapWidth = Math.min(windowWidth - 32, MAX_WIDTH);
  const { showError } = useToast();

  const trail = trpc.zukan.myTrail.useQuery({ limit: 300 });
  const createCard = trpc.ogp.createShareCard.useMutation();

  const [range, setRange] = useState<LostSearchRange>("today");
  const [seen, setSeen] = useState<SeenMap>({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [zoom, setZoom] = useState(16);
  const [sharing, setSharing] = useState(false);
  const shareInFlight = useRef(false);

  useEffect(() => {
    void loadSeen().then(setSeen);
  }, []);

  const now = Date.now();
  const candidates = useMemo(
    () => pickLostCandidates<TrailPoint>(trail.data?.locations ?? [], range, now),
    // now は描画ごとに変わるので依存に入れない（範囲の境目は開き直せば更新される）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trail.data, range],
  );
  const remaining = useMemo(() => candidates.filter((c) => !seen[String(c.id)]), [candidates, seen]);

  // 選んでいる足あとが見た／範囲外になったら、残りのいちばん新しい足あとへ
  const selected =
    remaining.find((c) => c.id === selectedId) ?? remaining[0] ?? null;

  const markSeen = useCallback(
    (id: number) => {
      if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSeen((prev) => {
        const next = { ...prev, [String(id)]: Date.now() };
        void saveSeen(next);
        return next;
      });
      // 次は「ひとつ前（古い方）」の足あとへ進む
      const idx = remaining.findIndex((c) => c.id === id);
      const nextPoint = remaining[idx + 1] ?? remaining[idx - 1] ?? null;
      setSelectedId(nextPoint?.id ?? null);
    },
    [remaining],
  );

  const unmarkSeen = useCallback((id: number) => {
    setSeen((prev) => {
      const next = { ...prev };
      delete next[String(id)];
      void saveSeen(next);
      return next;
    });
    setSelectedId(id);
  }, []);

  const resetSeen = useCallback(() => {
    setSeen((prev) => {
      const next = { ...prev };
      for (const c of candidates) delete next[String(c.id)];
      void saveSeen(next);
      return next;
    });
    setSelectedId(null);
  }, [candidates]);

  const shareLost = useCallback(
    async (point: TrailPoint) => {
      if (shareInFlight.current) return;
      shareInFlight.current = true;
      setSharing(true);
      // Web はポップアップブロック回避のため、await より前に窓を開けておく
      const popup = prepareSharePopup();
      try {
        const res = await withShareTimeout(
          createCard.mutateAsync({ locationId: point.id }).then(async (card) => {
            const og = card.ogImageUrl ?? card.imageUrl;
            if (og && og.startsWith("https://")) await warmOgImageNow(og, 8000);
            return card;
          }),
          SHARE_CARD_TAKE_TIMEOUT_MS,
        );
        const areaLabel = point.municipality ?? point.prefecture ?? res.areaLabel ?? undefined;
        const shared = await shareMyLocation(res.url, areaLabel, { popup, kind: "lost" });
        if (shared) trackFunnel("map_share", "lost_item");
        else
          showError(
            Platform.OS === "web"
              ? "X の投稿画面を開けませんでした。ポップアップ許可を確認してください。"
              : "X の投稿画面を開けませんでした。時間をおいて再度お試しください。",
          );
      } catch (err) {
        closePreparedSharePopup(popup);
        showError(
          err instanceof ShareTimeoutError
            ? "共有リンクの作成に時間がかかっています。電波の良い場所で再度お試しください。"
            : "共有リンクの作成に失敗しました。時間をおいて再度お試しください。",
        );
      } finally {
        shareInFlight.current = false;
        setSharing(false);
      }
    },
    [createCard, showError],
  );

  const seenCount = candidates.length - remaining.length;

  return (
    <ScrollView contentContainerStyle={styles.scroll} testID="lost-search-screen">
      <View style={styles.inner}>
        <View style={styles.headingBlock}>
          <Text style={styles.eyebrow}>忘れ物さがし</Text>
          <Text style={styles.heading}>
            足あとを<Text style={styles.headingAccent}>新しい順</Text>にたどる
          </Text>
          <Text style={styles.lead}>
            チェックインした足あとを、最後の場所から順に並べました。探し終えた場所は「ここは見た」で消していけます。荷物の GPS タグが切れていても使えます。
          </Text>
        </View>

        <View style={styles.chips} accessibilityRole="tablist">
          {LOST_SEARCH_RANGES.map((r) => {
            const active = r === range;
            return (
              <Pressable
                key={r}
                onPress={() => {
                  setRange(r);
                  setSelectedId(null);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
                testID={`lost-range-${r}`}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {LOST_SEARCH_RANGE_LABEL[r]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {trail.isLoading ? (
          <ActivityIndicator color={color.accentPrimary} style={{ marginTop: 24 }} />
        ) : trail.isError ? (
          <Text style={styles.muted}>足あとを読み込めませんでした。電波の良い場所で開き直してください。</Text>
        ) : candidates.length === 0 ? (
          <EmptyRange range={range} onWiden={() => setRange(range === "today" ? "48h" : "7d")} />
        ) : (
          <>
            {selected ? (
              <View style={styles.mapWrap}>
                <LazyPrecisionTileMap
                  locations={remaining}
                  customCenter={{ lat: selected.lat, lng: selected.lng }}
                  width={mapWidth}
                  height={windowWidth < 640 ? 280 : 340}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  showInfoPanel={false}
                  markerSize={32}
                  onPointPress={(p) => setSelectedId(p.id)}
                />
                {/* 選んでいる足あと（地図の真ん中）に輪を重ねる */}
                <View pointerEvents="none" style={styles.centerRing} testID="lost-selected-ring" />
              </View>
            ) : null}

            {selected ? (
              <SelectedCard
                point={selected}
                now={now}
                sharing={sharing}
                onSeen={() => markSeen(selected.id)}
                onShare={() => void shareLost(selected)}
              />
            ) : (
              <View style={styles.card} testID="lost-all-seen">
                <Text style={styles.cardTitle}>この範囲の足あとは全部見ました</Text>
                <Text style={styles.muted}>
                  範囲を広げるか、警察への届け出（下）を考えてみてください。
                </Text>
                <Pressable onPress={resetSeen} style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
                  <Text style={styles.ghostText}>見た印を消して、最初からたどる</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.listHeader}>
              <Text style={styles.listTitle}>
                {LOST_SEARCH_RANGE_LABEL[range]}の足あと {candidates.length}か所
              </Text>
              {seenCount > 0 ? <Text style={styles.muted}>見た {seenCount}か所</Text> : null}
            </View>
            <View style={styles.list}>
              {candidates.map((c, i) => {
                const isSeen = !!seen[String(c.id)];
                const isSelected = selected?.id === c.id;
                const gap = gapBeforeOlder(candidates, i);
                return (
                  <View key={c.id}>
                    <Pressable
                      onPress={() => (isSeen ? unmarkSeen(c.id) : setSelectedId(c.id))}
                      style={({ pressed }) => [
                        styles.row,
                        isSelected && styles.rowSelected,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${lostTimeLabel(c.recordedAt, now)} ${formatPlace(c)}${isSeen ? "（見た）" : ""}`}
                      testID={`lost-row-${c.id}`}
                    >
                      <Text style={[styles.rowTime, isSeen && styles.seenText]}>
                        {lostTimeLabel(c.recordedAt, now)}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowPlace, isSeen && styles.seenText]} numberOfLines={2}>
                          {formatPlace(c)}
                        </Text>
                        {c.placeName ? (
                          <Text style={[styles.rowSub, isSeen && styles.seenText]} numberOfLines={1}>
                            {c.placeName}
                          </Text>
                        ) : null}
                      </View>
                      {isSeen ? (
                        <View style={styles.seenBadge}>
                          <MaterialIcons name="check" size={14} color={color.textMuted} />
                          <Text style={styles.seenBadgeText}>見た</Text>
                        </View>
                      ) : (
                        <MaterialIcons name="chevron-right" size={20} color={color.textMuted} />
                      )}
                    </Pressable>
                    {gap != null ? (
                      <View style={styles.gap} testID={`lost-gap-${c.id}`}>
                        <MaterialIcons name="more-vert" size={16} color={color.textMuted} />
                        <Text style={styles.gapText}>
                          この間の{durationLabel(gap)}は足あとがありません。乗り物の中や、チェックインしなかった場所も思い出してみてください。
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        )}

        <View style={styles.card} testID="lost-police">
          <Text style={styles.cardTitle}>見つからないときは</Text>
          <Text style={styles.body}>
            駅や電車の中なら駅の窓口へ、道やお店なら近くの交番へ。警察に届いた落とし物は、都道府県警察のサイトでまとめて探せます。
          </Text>
          <Pressable
            onPress={() => void openExternalUrl(POLICE_LOST_FOUND_URL)}
            style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
            accessibilityRole="link"
            testID="lost-police-link"
          >
            <Text style={styles.ghostText}>落とし物の届出・検索（警察庁）</Text>
          </Pressable>
          <Text style={styles.muted}>
            クレジットカードやスマホは、届け出とは別に、カード会社や携帯会社へ止める連絡をしてください。
          </Text>
        </View>

        <View style={styles.tip}>
          <MaterialIcons name="lightbulb-outline" size={18} color={color.accentOrangeText} />
          <Text style={styles.tipText}>
            乗り換えや休憩のときに1回チェックインしておくと、次に何かを置き忘れたとき、ここでたどれます。
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

function SelectedCard({
  point,
  now,
  sharing,
  onSeen,
  onShare,
}: {
  point: TrailPoint;
  now: number;
  sharing: boolean;
  onSeen: () => void;
  onShare: () => void;
}) {
  return (
    <View style={styles.card} testID="lost-selected">
      <Text style={styles.selectedTime}>{lostTimeLabel(point.recordedAt, now)} にいた場所</Text>
      <Text style={styles.cardTitle}>{formatPlace(point)}</Text>
      {point.placeName ? <Text style={styles.body}>{point.placeName}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          onPress={() => void openExternalUrl(directionsUrl(point.lat, point.lng))}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          accessibilityRole="link"
          testID="lost-directions"
        >
          <MaterialIcons name="directions-walk" size={18} color={color.textOnAccent} />
          <Text style={styles.primaryText}>ここへの道順</Text>
        </Pressable>
        <Pressable
          onPress={onSeen}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          accessibilityRole="button"
          testID="lost-mark-seen"
        >
          <MaterialIcons name="check" size={18} color={color.accentPrimary} />
          <Text style={styles.secondaryText}>ここは見た</Text>
        </Pressable>
      </View>

      <View style={styles.linkRow}>
        <Pressable
          onPress={() => void openExternalUrl(nearbySearchUrl("交番", point.lat, point.lng))}
          accessibilityRole="link"
          hitSlop={6}
        >
          <Text style={styles.linkText}>このあたりの交番</Text>
        </Pressable>
        <Pressable
          onPress={() => void openExternalUrl(nearbySearchUrl("駅", point.lat, point.lng))}
          accessibilityRole="link"
          hitSlop={6}
        >
          <Text style={styles.linkText}>このあたりの駅</Text>
        </Pressable>
      </View>

      <View style={styles.divider} />
      <Text style={styles.body}>
        ここに置いてきたかもしれないときは、地図カードつきで X に投稿できます。見かけた人には、駅か交番に届けてもらうようお願いする文になっています（直接の受け渡しは頼みません）。
      </Text>
      <Pressable
        onPress={onShare}
        disabled={sharing}
        style={({ pressed }) => [styles.xButton, (pressed || sharing) && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ disabled: sharing }}
        testID="lost-share-x"
      >
        <Text style={styles.xButtonText}>{sharing ? "投稿画面を準備中…" : "ここで落としましたと X に投稿"}</Text>
      </Pressable>
      <Text style={styles.muted}>ハッシュタグ #{LOST_HASHTAG} が付きます。</Text>
    </View>
  );
}

function EmptyRange({ range, onWiden }: { range: LostSearchRange; onWiden: () => void }) {
  return (
    <View style={styles.card} testID="lost-empty">
      <Text style={styles.cardTitle}>{LOST_SEARCH_RANGE_LABEL[range]}の足あとはありません</Text>
      <Text style={styles.body}>
        チェックインした場所だけが足あとに残ります。Google マップのタイムラインをオンにしている人は、そちらにも記録が残っているかもしれません。
      </Text>
      {range !== "7d" ? (
        <Pressable onPress={onWiden} style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
          <Text style={styles.ghostText}>範囲を広げる</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => navigate.toCheckinTab()}
        style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
      >
        <Text style={styles.ghostText}>いまの場所をチェックインする</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 64 },
  inner: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", gap: spacing.md },
  headingBlock: { gap: 4 },
  eyebrow: { fontSize: 14, fontWeight: "700", color: color.textSecondary },
  heading: { fontSize: 24, fontWeight: "900", color: color.textPrimary, lineHeight: 32 },
  headingAccent: { color: color.accentOrangeText },
  lead: { fontSize: 14, lineHeight: 21, color: color.textSecondary, marginTop: 4 },
  chips: { flexDirection: "row", gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  chipActive: { borderColor: color.accentPrimary, backgroundColor: color.accentPrimary },
  chipText: { fontSize: 14, fontWeight: "700", color: color.textPrimary },
  chipTextActive: { color: color.textOnAccent },
  mapWrap: { alignSelf: "center", position: "relative" },
  centerRing: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 48,
    height: 48,
    marginLeft: -24,
    marginTop: -24,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: color.accentOrangeText,
  },
  card: {
    backgroundColor: color.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  selectedTime: { fontSize: 13, fontWeight: "700", color: color.accentOrangeText },
  cardTitle: { fontSize: 17, fontWeight: "800", color: color.textPrimary, lineHeight: 24 },
  body: { fontSize: 13, lineHeight: 20, color: color.textSecondary },
  muted: { fontSize: 12, lineHeight: 18, color: color.textMuted },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: borderRadius.md,
    backgroundColor: color.accentPrimary,
  },
  primaryText: { color: color.textOnAccent, fontSize: 15, fontWeight: "800" },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    backgroundColor: color.surface,
  },
  secondaryText: { color: color.accentPrimary, fontSize: 15, fontWeight: "800" },
  linkRow: { flexDirection: "row", gap: 16 },
  linkText: { color: color.accentPrimary, fontSize: 13, textDecorationLine: "underline" },
  divider: { height: 1, backgroundColor: color.border, marginVertical: 4 },
  xButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: borderRadius.md,
    backgroundColor: color.textPrimary,
  },
  xButtonText: { color: color.surface, fontSize: 15, fontWeight: "800", textAlign: "center" },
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
  listHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  listTitle: { fontSize: 15, fontWeight: "800", color: color.textPrimary },
  list: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  rowSelected: { backgroundColor: color.surfaceEmphasis },
  rowTime: { width: 72, fontSize: 14, fontWeight: "800", color: color.textPrimary },
  rowPlace: { fontSize: 14, color: color.textPrimary, lineHeight: 20 },
  rowSub: { fontSize: 12, color: color.textSecondary },
  seenText: { color: color.textMuted, textDecorationLine: "line-through" },
  seenBadge: { flexDirection: "row", alignItems: "center", gap: 2 },
  seenBadgeText: { fontSize: 12, color: color.textMuted },
  gap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: color.bg,
  },
  gapText: { flex: 1, fontSize: 12, lineHeight: 18, color: color.textSecondary },
  tip: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  tipText: { flex: 1, fontSize: 13, lineHeight: 20, color: color.textSecondary },
  pressed: { opacity: 0.7 },
});
