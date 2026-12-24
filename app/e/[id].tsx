/**
 * app/e/[id].tsx — イベントの「当日公式ページ」（2026-12-23 課金会議の決定: まず無料で試す）。
 *
 * - URL 1本で、アプリもログインも無しに開ける。X に貼るとクローラーは api/e/[id].ts の地図カードを見る
 * - 中身は「会場のいま」と同じカード（会場の正確なピン・参加表明の人数・いまここにいる）＋道順＋共有
 * - 出さないもの: 推し本人の現在地・誰が来たかの一覧。終わったら「終了しました」
 */
import { useEffect } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import MaterialIcons from "@/lib/icons/material-icons";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { HeaderHomeButton } from "@/components/molecules/header-back-button";
import { EventCard } from "@/components/events/events-screen";
import { useAuth } from "@/hooks/use-auth";
import { useResponsive } from "@/hooks/use-responsive";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { trackFunnel } from "@/lib/funnel-track";
import { openExternalUrl, openTwitterShare } from "@/lib/navigation/external-links";
import { extractVenueCoordinates } from "@/modules/event/core/event-day";
import { buildOgRedirectImageTarget } from "@/lib/ogp/share-meta";
import { color } from "@/theme/tokens";

const APP_ORIGIN = "https://surechigai.kimito.link";

export default function EventDayPageRoute() {
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  const id = typeof params.id === "string" && /^\d{1,9}$/.test(params.id) ? Number(params.id) : null;
  const { isAuthenticated } = useAuth();
  const { isDesktop } = useResponsive();
  const trpcReady = useTrpcReady();

  useEffect(() => {
    trackFunnel("events_view", "event_page");
  }, []);

  return (
    <ScreenContainer
      containerClassName="bg-background"
      headerProps={{
        title: "当日の会場",
        showCharacters: false,
        isDesktop,
        showLoginButton: !isAuthenticated,
        showMenu: true,
        leftElement: <HeaderHomeButton />,
        variant: "compact",
      }}
    >
      <ScrollView contentContainerStyle={styles.content} testID="event-day-page">
        {id == null ? (
          <Message text="ページが見つかりません" />
        ) : trpcReady ? (
          <EventDayBody id={id} isAuthenticated={isAuthenticated} />
        ) : (
          <Loading />
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function EventDayBody({ id, isAuthenticated }: { id: number; isAuthenticated: boolean }) {
  const q = trpc.event.getById.useQuery({ id }, { staleTime: 30_000, retry: 1 });
  if (q.isLoading) return <Loading />;
  const event = q.data;
  if (!event || event.status === "canceled") return <Message text="このイベントは見つからないか、中止になりました" />;

  const ended = event.endAt != null && new Date(event.endAt).getTime() < Date.now();
  const coords = event.visibility === "public" ? extractVenueCoordinates(event.description) : null;
  const pageUrl = `${APP_ORIGIN}/e/${event.id}`;

  const openRoute = () => {
    if (!coords) return;
    void openExternalUrl(
      `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`,
    );
  };
  // 限定公開は会場を伏せるので「会場はここ」と言わない（2026-12-24 別 AI レビュー）
  const shareText = coords
    ? `${event.title} の会場はここ。着いたら現在地を刻もう #すれ違ひ通信`
    : `${event.title} の当日ページ。着いたら現在地を刻もう #すれ違ひ通信`;
  // シェアする前に、X に出る文章とカード画像を確かめられるようにする（2026-12-24 ユーザー目線の点検）。
  // 画像は api/e/[id].ts の og:image と同じ /api/og の地図カード（CLAUDE.md ディレクティブ 0.7）。
  const cardImageUrl = coords
    ? buildOgRedirectImageTarget({
        origin: APP_ORIGIN,
        location: {
          area: event.venueName ?? event.prefecture ?? null,
          prefecture: event.prefecture ?? null,
          address: null,
          lat: coords.lat,
          lng: coords.lng,
          hasLocation: true,
          zoom: 16,
          recordedAt: null,
        },
        username: null,
      })
    : null;
  const share = () => {
    trackFunnel("map_share", "event_page");
    void openTwitterShare(shareText, pageUrl);
  };

  return (
    <View style={styles.body}>
      {ended ? (
        <View style={styles.endedBanner} testID="event-ended">
          <Text style={styles.endedText}>このイベントは終了しました</Text>
        </View>
      ) : null}
      <EventCard event={event} isAuthenticated={isAuthenticated} returnTo={`/e/${event.id}`} />
      <View style={styles.actions}>
        {coords && !ended ? (
          <Pressable
            onPress={openRoute}
            accessibilityRole="link"
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            testID="event-route"
          >
            <MaterialIcons name="directions" size={18} color={color.accentPrimary} />
            <Text style={styles.secondaryText}>会場への道順</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={share}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          testID="event-share"
        >
          <MaterialIcons name="ios-share" size={18} color={color.accentPrimary} />
          <Text style={styles.secondaryText}>このページを X でシェア</Text>
        </Pressable>
      </View>
      {!ended ? (
        <View style={styles.preview} testID="event-share-preview" accessibilityLabel="Xでシェアしたときの見え方のプレビュー">
          <Text style={styles.previewHead}>𝕏 でシェアすると、こう見えます</Text>
          <Text style={styles.previewText}>
            {shareText} <Text style={styles.previewLink}>{pageUrl.replace(/^https?:\/\//, "")}</Text>
          </Text>
          {cardImageUrl ? (
            <Image
              source={{ uri: cardImageUrl }}
              style={styles.previewImage}
              contentFit="cover"
              transition={200}
              accessibilityLabel={`${event.venueName ?? "会場"}の地図カード`}
            />
          ) : null}
        </View>
      ) : null}
      <Text style={styles.note}>
        このページはアプリが無くても開けます。{Platform.OS === "web" ? "" : "\n"}出るのは会場の場所だけで、来た人の名前は出ません。
      </Text>
    </View>
  );
}

function Loading() {
  return (
    <View style={styles.state}>
      <ActivityIndicator color={color.accentPrimary} />
      <Text style={styles.stateText}>読み込み中…</Text>
    </View>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <MaterialIcons name="event-busy" size={28} color={color.textMuted} />
      <Text style={styles.stateText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, maxWidth: 640, width: "100%", alignSelf: "center" },
  body: { gap: 12 },
  actions: { gap: 8 },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    paddingHorizontal: 16,
  },
  secondaryText: { color: color.accentPrimary, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  note: { color: color.textMuted, fontSize: 12, lineHeight: 18 },
  preview: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  previewHead: { color: color.accentPrimary, fontSize: 13, fontWeight: "700" },
  previewText: { color: color.textPrimary, fontSize: 14, lineHeight: 20 },
  previewLink: { color: "#1D9BF0" },
  previewImage: { width: "100%", aspectRatio: 1200 / 630, borderRadius: 12, backgroundColor: color.border },
  endedBanner: { borderRadius: 12, padding: 12, backgroundColor: color.surface, borderWidth: 1, borderColor: color.textMuted },
  endedText: { color: color.textPrimary, fontSize: 14, fontWeight: "700", textAlign: "center" },
  state: { alignItems: "center", gap: 8, paddingVertical: 48 },
  stateText: { color: color.textMuted, fontSize: 14 },
});
