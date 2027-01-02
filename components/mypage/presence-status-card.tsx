/**
 * マイページ上部の「居場所カード」（2026-12-29 りんくさん「居場所の ON/OFF がぱっと分かりにくい」）。
 *
 * 以前はマイページ最下部の閉じた「設定」の2番目にスイッチがあり、OFF の線は白地にほぼ見えなかった。
 * 「ぱっと見て分からない機能は無いのと同じ」なので、プロフィールのすぐ下に常に出し、
 * 地図・色・言葉の3つで ON/OFF と「いま本当にほかの人の地図に出ているか」を一目で分かるようにする。
 *
 * - 「地図に出ているか」は設定値ではなくサーバーの記録（presence.list の isSelf＝5分以内）で決める。
 *   ON でもアプリを閉じて5分たてば消えるので、それをそのまま「ON・いまは地図に出ていません」と出す。
 * - iOS は Apple の決まりで、地図に出るのは「いまの場所を地図に出す」を押したときだけ（約5分）。残り時間を出す。
 * - 場所はぼかさない（正確な座標にピン）。OFF を勧める文言は出さない。
 */
import { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, Switch, StyleSheet, type LayoutChangeEvent } from "react-native";
import { Image } from "expo-image";
import { normalizeTwitterAvatarUrl } from "@/lib/profile-image";
import MaterialIcons from "@/lib/icons/material-icons";
import { MapTile } from "@/components/molecules/map-tile";
import { getVisibleTiles, projectPoint } from "@/components/organisms/precision-tile-map";
import { trpc } from "@/lib/trpc";
import { useMySignal } from "@/hooks/use-my-signal";
import { navigate } from "@/lib/navigation";
import { LIVE_PRESENCE_STALE_MS } from "@/modules/encounter/core/live-presence";
import { color, palette } from "@/theme/tokens";

export type PresenceCardState = "loading" | "paused" | "visible" | "on_hidden" | "off";

/** カードの状態を決める（画面と回帰テストで同じものを使う） */
export function presenceCardState(input: {
  settingsLoading: boolean;
  isPausing: boolean;
  liveEnabled: boolean;
  selfVisible: boolean;
}): PresenceCardState {
  if (input.settingsLoading) return "loading";
  if (input.isPausing) return "paused";
  if (!input.liveEnabled) return "off";
  return input.selfVisible ? "visible" : "on_hidden";
}

/** 地図から消えるまでの残り分（切り上げ）。0 なら消えている */
export function presenceMinutesLeft(updatedAt: string, nowMs: number): number {
  const t = new Date(updatedAt).getTime();
  if (!Number.isFinite(t)) return 0;
  const left = t + LIVE_PRESENCE_STALE_MS - nowMs;
  return left <= 0 ? 0 : Math.ceil(left / 60_000);
}

function agoLabel(updatedAt: string, nowMs: number): string {
  const sec = Math.max(0, Math.round((nowMs - new Date(updatedAt).getTime()) / 1000));
  if (sec < 60) return "たった今";
  return `${Math.floor(sec / 60)}分前`;
}

type Props = {
  settingsLoading: boolean;
  isPausing: boolean;
  liveEnabled: boolean;
  toggleLivePresence: (value: boolean) => void;
  livePresenceLoading: boolean;
  profileImage?: string | null;
  liveManual?: {
    manualCheckIn: boolean;
    checkInNow: () => Promise<boolean>;
    isCheckingIn: boolean;
    lastCheckInAt: number | null;
    checkInError: string | null;
  };
};

const MAP_HEIGHT = 132;
const ZOOM = 16;

type SelfPresence = { lat: number; lng: number; place: string | null; updatedAt: string };

export function PresenceStatusCard(props: Props) {
  const { liveEnabled, isPausing } = props;
  const presenceQuery = trpc.presence.list.useQuery(undefined, {
    enabled: liveEnabled && !isPausing,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
  const self = liveEnabled && !isPausing ? (presenceQuery.data ?? []).find((m) => m.isSelf) ?? null : null;
  const { data: signal } = useMySignal();

  // 「1分前」「あと3分」を進めるための時計
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <PresenceStatusCardView
      {...props}
      // 地図に出ているかの初回確認中も「確認中」にする（一瞬「出ていません」を見せない）
      presenceChecking={liveEnabled && !isPausing && presenceQuery.isLoading}
      self={self}
      fallbackPoint={signal?.latestLocation ? { lat: signal.latestLocation.lat, lng: signal.latestLocation.lng } : null}
      nowMs={nowMs}
    />
  );
}

/** 見た目だけ（データ取得なし）。画面確認でも使えるように分けてある */
export function PresenceStatusCardView({
  settingsLoading,
  isPausing,
  liveEnabled,
  toggleLivePresence,
  livePresenceLoading,
  profileImage,
  liveManual,
  presenceChecking,
  self,
  fallbackPoint,
  nowMs,
}: Props & {
  presenceChecking: boolean;
  self: SelfPresence | null;
  fallbackPoint: { lat: number; lng: number } | null;
  nowMs: number;
}) {
  const manual = liveManual?.manualCheckIn ?? false;
  const selfVisible = self != null && presenceMinutesLeft(self.updatedAt, nowMs) > 0;
  const state = presenceCardState({
    settingsLoading: settingsLoading || presenceChecking,
    isPausing,
    liveEnabled,
    selfVisible,
  });

  const isOn = state === "visible" || state === "on_hidden";
  const mapPoint = selfVisible && self ? { lat: self.lat, lng: self.lng } : fallbackPoint;
  const place = selfVisible ? self?.place ?? null : null;

  let title: string;
  let sub: string;
  if (state === "loading") {
    title = "確認しています…";
    sub = "居場所の公開状態を読み込んでいます";
  } else if (state === "paused") {
    title = "一時停止中";
    sub = "足あとを一時停止している間は、地図に出せません。下の「設定」から再開できます";
  } else if (state === "visible" && self) {
    const left = presenceMinutesLeft(self.updatedAt, nowMs);
    title = "いま地図に出ています";
    sub = manual
      ? `あと${left}分で地図から消えます（${agoLabel(self.updatedAt, nowMs)}に出しました）`
      : `みんなの地図に、あなたのアイコンと正確な場所が出ています（${agoLabel(self.updatedAt, nowMs)}に更新・アプリを開いている間）`;
  } else if (state === "on_hidden") {
    title = "ON・いまは地図に出ていません";
    sub = manual
      ? "「いまの場所を地図に出す」を押すと、約5分間みんなの地図に出ます"
      : "アプリを開いていると、1分ほどでみんなの地図に出ます";
  } else {
    title = "地図に出ていません";
    sub = manual
      ? "ON にすると、ボタンを押したときだけ約5分間、みんなの地図にあなたのアイコンと正確な場所が出ます"
      : "ON にすると、みんなの地図にあなたのアイコンと正確な場所が出ます";
  }

  const toneColor = state === "visible" ? palette.kimitoOrangeText : isOn ? palette.kimitoBlue : color.textPrimary;
  const switchDisabled = settingsLoading || livePresenceLoading || isPausing;

  return (
    <View
      style={[styles.card, state === "visible" ? styles.cardVisible : isOn ? styles.cardOn : styles.cardOff]}
      testID="mypage-presence-card"
      accessibilityLabel={`居場所の公開: ${title}`}
    >
      <PresenceMiniMap
        point={mapPoint}
        live={state === "visible"}
        place={place}
        profileImage={profileImage ?? null}
        emptyLabel={state === "loading" ? "" : isOn ? "いまは地図に出ていません" : "地図に出ていません"}
      />

      <View style={styles.statusRow}>
        <View style={styles.statusText}>
          <Text style={styles.kicker}>居場所をリアルタイム公開</Text>
          <View style={styles.titleRow}>
            {state === "visible" ? <View style={styles.liveDot} /> : null}
            <Text style={[styles.title, { color: toneColor }]}>{title}</Text>
          </View>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <View style={styles.switchCol}>
          {/* 読み込み中はスイッチを出さない（一瞬 OFF に見せない） */}
          {state === "loading" ? null : (
            <>
              <Switch
                value={liveEnabled}
                onValueChange={toggleLivePresence}
                disabled={switchDisabled}
                trackColor={{ false: palette.gray600, true: palette.kimitoBlue }}
                thumbColor={palette.white}
                // Web の Switch は ON のつまみが既定で緑になるので白に揃える
                {...({ activeThumbColor: palette.white } as object)}
                accessibilityLabel="居場所をリアルタイム公開"
                testID="mypage-presence-switch"
              />
              <Text style={[styles.switchLabel, { color: liveEnabled ? palette.kimitoBlue : color.textSecondary }]}>
                {liveEnabled ? "ON" : "OFF"}
              </Text>
            </>
          )}
        </View>
      </View>

      {state === "off" ? (
        <Pressable
          onPress={() => toggleLivePresence(true)}
          disabled={switchDisabled}
          accessibilityRole="button"
          style={({ pressed }) => [styles.primaryButton, (pressed || switchDisabled) && { opacity: 0.8 }]}
          testID="mypage-presence-turn-on"
        >
          <MaterialIcons name="my-location" size={18} color={palette.white} />
          <Text style={styles.primaryButtonText}>ON にして地図に出る</Text>
        </Pressable>
      ) : null}

      {manual && isOn && liveManual ? (
        <View style={styles.manualBlock}>
          <Pressable
            onPress={() => void liveManual.checkInNow()}
            disabled={liveManual.isCheckingIn}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryButton, (pressed || liveManual.isCheckingIn) && { opacity: 0.8 }]}
            testID="mypage-presence-checkin-now"
          >
            <MaterialIcons name="my-location" size={18} color={palette.white} />
            <Text style={styles.primaryButtonText}>
              {liveManual.isCheckingIn
                ? "地図に出しています…"
                : state === "visible"
                  ? "いまの場所でもう一度出す"
                  : "いまの場所を地図に出す"}
            </Text>
          </Pressable>
          {liveManual.checkInError ? <Text style={styles.errorText}>{liveManual.checkInError}</Text> : null}
        </View>
      ) : null}

      {state === "visible" ? (
        <Pressable
          onPress={() => navigate.toNearby()}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondaryButton, pressed && { opacity: 0.8 }]}
        >
          <MaterialIcons name="people" size={18} color={palette.kimitoBlue} />
          <Text style={styles.secondaryButtonText}>みんなの地図で自分を見る</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 小さな地図。出ているときは橙の輪＋アイコン、出ていないときは白く沈めた地図に文言 */
function PresenceMiniMap({
  point,
  live,
  place,
  profileImage,
  emptyLabel,
}: {
  point: { lat: number; lng: number } | null;
  live: boolean;
  place: string | null;
  profileImage: string | null;
  emptyLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Math.abs(w - width) > 1) setWidth(w);
  };
  const view = useMemo(() => {
    if (!point || width === 0) return null;
    const { tiles, topLeft } = getVisibleTiles(point, width, MAP_HEIGHT, ZOOM);
    const p = projectPoint(point, topLeft, ZOOM);
    return { tiles, p };
  }, [point, width]);

  return (
    <View style={styles.map} onLayout={onLayout}>
      {view
        ? view.tiles.map((t) => (
            <MapTile key={t.key} url={t.url} style={[styles.tile, { left: t.left, top: t.top }]} />
          ))
        : null}
      {view && live ? (
        <>
          <View pointerEvents="none" style={[styles.ring, { left: view.p.x - 42, top: view.p.y - 42 }]} />
          <View pointerEvents="none" style={[styles.pin, { left: view.p.x - 20, top: view.p.y - 20 }]}>
            {profileImage ? (
              <Image source={{ uri: normalizeTwitterAvatarUrl(profileImage) ?? profileImage }} style={styles.pinImage} contentFit="cover" />
            ) : (
              <MaterialIcons name="person" size={22} color={palette.white} />
            )}
          </View>
          {place ? (
            <View pointerEvents="none" style={[styles.placeLabel, { top: Math.max(4, view.p.y - 70) }]}>
              <Text style={styles.placeLabelText} numberOfLines={1}>
                {place}にいるよ
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <View pointerEvents="none" style={styles.dimOverlay}>
          {emptyLabel ? (
            <View style={styles.emptyChip}>
              <MaterialIcons name="location-off" size={16} color={color.textSecondary} />
              <Text style={styles.emptyText}>{emptyLabel}</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 2,
    overflow: "hidden",
    backgroundColor: palette.white,
    marginTop: 12,
  },
  cardVisible: { borderColor: palette.kimitoOrange },
  cardOn: { borderColor: palette.kimitoBlue },
  cardOff: { borderColor: palette.gray600 },
  map: {
    height: MAP_HEIGHT,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  tile: { position: "absolute", width: 256, height: 256 },
  ring: {
    position: "absolute",
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#DD65002E",
    borderWidth: 2,
    borderColor: "#DD650080",
  },
  pin: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: palette.white,
    backgroundColor: palette.kimitoOrange,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  pinImage: { width: 34, height: 34, borderRadius: 17 },
  placeLabel: {
    position: "absolute",
    alignSelf: "center",
    left: 12,
    right: 12,
    alignItems: "center",
  },
  placeLabelText: {
    backgroundColor: palette.white,
    color: color.textPrimary,
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: "hidden",
  },
  dimOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "#F1F5F9B8",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: palette.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  emptyText: { fontSize: 13, fontWeight: "700", color: color.textSecondary },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 12,
  },
  statusText: { flex: 1, minWidth: 0 },
  kicker: { fontSize: 12, fontWeight: "700", color: color.textSecondary },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.kimitoOrange },
  title: { fontSize: 17, fontWeight: "800", flexShrink: 1 },
  sub: { fontSize: 12, lineHeight: 18, color: color.textSecondary, marginTop: 3 },
  switchCol: { alignItems: "center", justifyContent: "center", minWidth: 56, minHeight: 44 },
  switchLabel: { fontSize: 12, fontWeight: "800", marginTop: 2, minHeight: 16 },
  primaryButton: {
    marginHorizontal: 14,
    marginBottom: 12,
    borderRadius: 12,
    minHeight: 44,
    paddingVertical: 12,
    backgroundColor: palette.kimitoOrange,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryButtonText: { color: palette.white, fontSize: 15, fontWeight: "800" },
  manualBlock: { gap: 0 },
  errorText: { fontSize: 12, color: color.textSecondary, marginHorizontal: 14, marginTop: -6, marginBottom: 10 },
  secondaryButton: {
    marginHorizontal: 14,
    marginBottom: 12,
    borderRadius: 12,
    minHeight: 44,
    paddingVertical: 12,
    backgroundColor: palette.kimitoBlueSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryButtonText: { color: palette.kimitoBlue, fontSize: 14, fontWeight: "800" },
});
