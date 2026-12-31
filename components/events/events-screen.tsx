/**
 * イベント・ライブ当日の「会場のいま」画面（2026-12-22。対象: コミケ C109 / 東京ビッグサイト）。
 *
 * - ライブ中の集まり → 予定の集まり の順に並べる（event.listLive / event.listUpcoming。どちらも公開API）
 * - 会場の座標が説明文にあれば、その正確な地点を小さな地図で出す（丸めない）
 * - ログイン中は、ライブ中の集まりで「いまここにいる」→ 参加表明（eventParticipation.create）
 *   → そのまま通常のチェックイン（/checkin?start）へ。シェアは既存の地図カード（/api/og）を使う
 * - 各集まりに通報（運営宛メール）。作成UI・DM は置かない
 */
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import MaterialIcons from "@/lib/icons/material-icons";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { HeaderHomeButton } from "@/components/molecules/header-back-button";
import { LazyPrecisionTileMap } from "@/lib/lazy-heavy-components";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { useResponsive } from "@/hooks/use-responsive";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { trackFunnel } from "@/lib/funnel-track";
import { formatCoordinate } from "@/lib/parse-coordinate-input";
import { color, palette } from "@/theme/tokens";
import appConfig from "@/app.config.json";
import {
  buildEventReportMailto,
  canJoinNow,
  eventDescriptionForDisplay,
  extractVenueCoordinates,
  formatEventWhenJst,
  mergeLiveAndUpcoming,
} from "@/modules/event/core/event-day";

type EventView = inferRouterOutputs<AppRouter>["event"]["listLive"][number];

export function EventsScreen() {
  const { isAuthenticated } = useAuth();
  const { isDesktop } = useResponsive();
  const params = useLocalSearchParams<{ from?: string }>();
  const trpcReady = useTrpcReady();

  useEffect(() => {
    trackFunnel("events_view", typeof params.from === "string" ? params.from : undefined);
    // 開いた1回だけ数える
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ScreenContainer
      containerClassName="bg-background"
      headerProps={{
        title: "会場のいま",
        showCharacters: false,
        isDesktop,
        showLoginButton: !isAuthenticated,
        showMenu: true,
        leftElement: <HeaderHomeButton />,
        variant: "compact",
      }}
    >
      <ScrollView contentContainerStyle={styles.content} testID="events-screen">
        <View style={styles.intro}>
          <Text style={styles.title} accessibilityRole="header">
            会場のいま
          </Text>
          <Text style={styles.lead}>
            ライブ中の集まりで「いまここにいる」を押すと、そのまま現在地を記録できます。
          </Text>
        </View>
        {trpcReady ? <EventsList isAuthenticated={isAuthenticated} /> : <LoadingRow />}
      </ScrollView>
    </ScreenContainer>
  );
}

function LoadingRow() {
  return (
    <View style={styles.stateRow}>
      <ActivityIndicator color={color.accentPrimary} />
      <Text style={styles.stateText}>読み込み中…</Text>
    </View>
  );
}

function EventsList({ isAuthenticated }: { isAuthenticated: boolean }) {
  const live = trpc.event.listLive.useQuery(undefined, { staleTime: 30_000, retry: 1 });
  const upcoming = trpc.event.listUpcoming.useQuery({ limit: 20 }, { staleTime: 60_000, retry: 1 });

  if (live.isLoading || upcoming.isLoading) return <LoadingRow />;

  const liveRows = live.data ?? [];
  const upcomingRows = mergeLiveAndUpcoming(liveRows, upcoming.data ?? []).slice(liveRows.length);

  if (liveRows.length === 0 && upcomingRows.length === 0) {
    return (
      <View style={styles.empty} testID="events-empty">
        <MaterialIcons name="event-available" size={28} color={color.textMuted} />
        <Text style={styles.emptyTitle}>
          {live.isError && upcoming.isError ? "集まりを読み込めませんでした" : "いまライブ中・予定の集まりはありません"}
        </Text>
        <Text style={styles.stateText}>当日になると、ここに会場と参加表明の人数が出ます。</Text>
      </View>
    );
  }

  return (
    <View style={styles.sections}>
      {liveRows.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ライブ中</Text>
          {liveRows.map((e) => (
            <EventCard key={e.id} event={e} isAuthenticated={isAuthenticated} showPageLink />
          ))}
        </View>
      ) : null}
      {upcomingRows.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>これから</Text>
          {upcomingRows.map((e) => (
            <EventCard key={e.id} event={e} isAuthenticated={isAuthenticated} showPageLink />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function EventCard({
  event,
  isAuthenticated,
  showPageLink = false,
  returnTo = "/events",
}: {
  event: EventView;
  isAuthenticated: boolean;
  /** 一覧では当日公式ページ /e/<id> への入口を出す（ページ自身では出さない） */
  showPageLink?: boolean;
  /** 「いまここにいる」でログインへ行ったあとに戻る先（当日ページでは /e/<番号>） */
  returnTo?: string;
}) {
  // 限定公開（unlisted）は会場を伏せる約束。説明文に座標があってもピンは描かない（2026-12-24 別 AI レビュー）
  const coords = event.visibility === "public" ? extractVenueCoordinates(event.description) : null;
  const isLive = canJoinNow(event);
  // 開始前（ライブでも終了でもない）。「いまここにいる」がまだ無いので、いつ出るかを書く（2026-12-24 点検:
  //   SNS から来た人が「いまここにいる で記録できます」と読んでもボタンが見当たらず、次に何をするか分からなかった）
  const startMs = new Date(event.startAt).getTime();
  const upcoming = !isLive && Number.isFinite(startMs) && startMs > Date.now();
  // 開始前の「参加表明 0人」は、初めて来た人には人気が無いようにしか読めない。数えるのは当日からなので出さない
  const showParticipantCount = !(upcoming && event.participantCount === 0);
  const place = [event.venueName, event.prefecture].filter(Boolean).join("・");

  const openReport = () => {
    void Linking.openURL(buildEventReportMailto(appConfig.contact.email, event)).catch(() => {});
  };

  return (
    <View style={styles.card} testID={`event-card-${event.id}`}>
      <View style={styles.cardHead}>
        {isLive ? (
          <View style={styles.liveChip}>
            <View style={styles.liveDot} />
            <Text style={styles.liveChipText}>ライブ中</Text>
          </View>
        ) : null}
        <Text style={styles.when}>{formatEventWhenJst(event.startAt, event.endAt)}</Text>
      </View>
      <Text style={styles.cardTitle}>{event.title}</Text>
      {eventDescriptionForDisplay(event.description) ? (
        <Text style={styles.description} testID={`event-description-${event.id}`}>
          {eventDescriptionForDisplay(event.description)}
        </Text>
      ) : null}
      {place ? (
        <View style={styles.metaRow}>
          <MaterialIcons name="place" size={16} color={color.accentPrimary} />
          <Text style={styles.metaText}>{place}</Text>
        </View>
      ) : null}
      {showParticipantCount ? (
        <View style={styles.metaRow}>
          <MaterialIcons name="groups" size={16} color={color.textMuted} />
          <Text style={styles.metaText}>参加表明 {event.participantCount}人</Text>
        </View>
      ) : null}

      {coords ? (
        <View style={styles.mapWrap}>
          <LazyPrecisionTileMap
            locations={[
              {
                id: event.id,
                lat: coords.lat,
                lng: coords.lng,
                accuracyM: null,
                municipality: null,
                prefecture: event.prefecture,
                address: null,
                recordedAt: event.startAt,
              },
            ]}
            zoom={16}
            height={180}
            showInfoPanel={false}
            markerIcon="place"
            markerSize={32}
          />
          <Text style={styles.coord}>{formatCoordinate(coords.lat, coords.lng)}</Text>
        </View>
      ) : null}

      {upcoming ? (
        <View style={styles.upcomingNote} testID={`event-upcoming-${event.id}`}>
          <MaterialIcons name="schedule" size={16} color={color.accentPrimary} />
          <Text style={styles.upcomingText}>
            {formatEventWhenJst(event.startAt, null).replace(/〜$/, "")} から、ここに「いまここにいる」ボタンが出ます
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {isLive ? <JoinButton eventId={event.id} isAuthenticated={isAuthenticated} returnTo={returnTo} /> : null}
        {showPageLink ? (
          <Pressable
            onPress={() => router.navigate({ pathname: "/e/[id]", params: { id: String(event.id) } } as never)}
            accessibilityRole="link"
            accessibilityLabel={`「${event.title}」の当日ページを開く`}
            style={({ pressed }) => [styles.reportBtn, pressed && styles.pressed]}
            testID={`event-page-${event.id}`}
          >
            <MaterialIcons name="open-in-new" size={16} color={color.accentPrimary} />
            <Text style={[styles.reportText, { color: color.accentPrimary }]} numberOfLines={1}>当日ページ・共有</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={openReport}
          accessibilityRole="link"
          accessibilityLabel={`「${event.title}」を通報する`}
          style={({ pressed }) => [styles.reportBtn, pressed && styles.pressed]}
          testID={`event-report-${event.id}`}
        >
          <MaterialIcons name="flag" size={16} color={color.textMuted} />
          <Text style={styles.reportText} numberOfLines={1}>通報</Text>
        </Pressable>
      </View>
    </View>
  );
}

function JoinButton({
  eventId,
  isAuthenticated,
  returnTo,
}: {
  eventId: number;
  isAuthenticated: boolean;
  returnTo: string;
}) {
  const openLoginGuide = useLoginGuide();
  const [error, setError] = useState<string | null>(null);
  const join = trpc.eventParticipation.create.useMutation({
    onSuccess: () => {
      trackFunnel("event_join");
      // 通常のチェックインへ。ヘッダーのチェックインボタンと同じく start で測位を自動で始める
      router.navigate({ pathname: "/(tabs)/checkin", params: { start: String(Date.now()) } } as never);
    },
    onError: (e) => {
      // セッション切れは英語のサーバー文言を出さず、ログインへ案内する（2026-12-23 別 AI レビュー）
      if (e.data?.code === "UNAUTHORIZED") {
        setError("ログインが切れました。もう一度ログインしてから参加してください。");
        openLoginGuide({ returnTo });
        return;
      }
      setError(e.message || "参加表明できませんでした");
    },
  });

  const onPress = () => {
    setError(null);
    if (!isAuthenticated) {
      openLoginGuide({ returnTo });
      return;
    }
    join.mutate({ eventId });
  };

  return (
    <View style={styles.joinWrap}>
      <Pressable
        onPress={onPress}
        disabled={join.isPending}
        accessibilityRole="button"
        style={({ pressed }) => [styles.joinBtn, (pressed || join.isPending) && styles.pressed]}
        testID={`event-join-${eventId}`}
      >
        <MaterialIcons name="my-location" size={18} color={color.textOnAccent} />
        <Text style={styles.joinText} numberOfLines={isAuthenticated && !join.isPending ? 1 : 2}>
          {join.isPending ? "記録の準備中…" : isAuthenticated ? "いまここにいる" : "ログインして「いまここにいる」"}
        </Text>
      </Pressable>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: Platform.OS === "web" ? 120 : 48,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    gap: 16,
  },
  intro: { gap: 4 },
  title: { fontSize: 20, fontWeight: "700", color: color.textPrimary },
  description: { fontSize: 13, lineHeight: 20, color: color.textSecondary },
  lead: { fontSize: 14, lineHeight: 21, color: color.textSecondary },
  sections: { gap: 20 },
  section: { gap: 12 },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: color.textSecondary },
  stateRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 24 },
  stateText: { fontSize: 13, lineHeight: 19, color: color.textMuted },
  empty: {
    alignItems: "flex-start",
    gap: 6,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: color.textPrimary },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 8,
    padding: 14,
    gap: 8,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  liveChip: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.kimitoOrange },
  liveChipText: { fontSize: 13, fontWeight: "700", color: color.accentOrangeText },
  when: { fontSize: 13, color: color.textSecondary },
  cardTitle: { fontSize: 16, fontWeight: "700", color: color.textPrimary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 14, color: color.textSecondary, flexShrink: 1 },
  mapWrap: { gap: 4, borderRadius: 8, overflow: "hidden" },
  coord: {
    fontSize: 12,
    color: color.textMuted,
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
  },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 4, flexWrap: "wrap" },
  joinWrap: { flexShrink: 0, gap: 6 },
  upcomingNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: palette.kimitoBlueSoft,
  },
  upcomingText: { fontSize: 13, fontWeight: "700", color: color.textPrimary, flexShrink: 1 },
  joinBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: color.accentPrimary,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  joinText: { fontSize: 15, fontWeight: "700", color: color.textOnAccent, flexShrink: 0 },
  errorText: { fontSize: 13, color: color.dangerDark },
  reportBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: "auto",
  },
  reportText: { fontSize: 13, color: color.textMuted },
  pressed: { opacity: 0.8 },
});
