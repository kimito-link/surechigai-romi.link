/**
 * ポスト画面（封筒一覧）
 * 君斗りんくのすれ違ひ通信 MVP
 *
 * - 未開封の封筒を積み重ね演出（強調表示）
 * - タップで開封アニメーション → 相手カード表示
 * - 開封済みは履歴リスト
 * - pull-to-refresh
 * - 未ログイン時: X ログイン誘導
 *
 * 見た目(JSX)は post-screen-view.tsx に切り出し済み
 * (refactor-instructions.md Phase 7 Debt #11)。
 */

import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { View, Text, Pressable, Platform } from "react-native";
import { scheduleAfterIdle } from "@/lib/schedule-after-idle";
import MaterialIcons from "@/lib/icons/material-icons";
import { useState, useEffect, useCallback, useMemo } from "react";
import * as Haptics from "expo-haptics";
import { useToast } from "@/components/atoms/toast";
import { useScreenContextBar } from "@/hooks/use-screen-context-bar";
import { useResponsive } from "@/hooks/use-responsive";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { type EncounterItem } from "@/lib/post/encounter-shared";
import type { SignalAccountItem } from "@/components/organisms/signal-account-grid";
import { LazySignalAccountGrid } from "@/lib/lazy-heavy-components";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { useMySignal } from "@/hooks/use-my-signal";
import { LIVE_PRESENCE_PULSE_INTERVAL_MS } from "@/modules/encounter/core/live-presence";
import { navigate } from "@/lib/navigation";
import { useTabScrollToTop } from "@/hooks/use-tab-scroll-to-top";
import { useScreenFocused } from "@/hooks/use-screen-focused";
import { PostScreenView } from "@/components/post/post-screen-view";
import { OshiSearchEntry } from "@/components/post/oshi-search-entry";
import {
  FirstCheckinShareCard,
  shouldShowFirstCheckinShare,
} from "@/components/post/first-checkin-share-card";
import { styles } from "@/components/post/post-screen-styles";
import { color } from "@/theme/tokens";
import { runAfterModalDismiss } from "@/lib/after-modal-dismiss";

// ★2026-09-08 再有効化。2026-07-04 に 6058111eb で OOM 切り分けのため一時停止したが、
// 真因は別（lib/icons/material-icons.web.tsx の動的import + React 19 の無限sync再レンダリング）で
// b3337de で解決済みだった。診断書にも「presence refetch は旧仮説として無効」と明記がある。
// ＝ この機能は2ヶ月間、無実のまま止まっていた。
//
// ★「たぶん大丈夫」で戻していない。本番に対して10分ソークを2回回して比較した:
//   レーダーOFF（この変更前）: 判定OK / ヒープ 21.77→22.76MB(0.01MB/分) / エラー0件
//   レーダーON （この変更後）: コミットメッセージに記載
// 逃げ道の ?romiLiteHome=1 はそのまま残してある。
const LIVE_PRESENCE_RADAR_ENABLED = true;

/**
 * 認証済みホーム OOM の bisect 用キルスイッチ（恒久的に残す）。
 * docs/auth-home-oom-diagnosis-v2.md Phase 0-1: `?romiLiteHome=1` または
 * localStorage で立てると、地図/マーカーの重い描画を丸ごとスキップし、
 * ステータスライン・封筒レール・シグナル一覧だけの軽量表示にする。
 * これで OOM の原因がレーダーステージ配下かどうかを実機1回で二分できる。
 */
function isLiteHomeRequested() {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  try {
    return (
      new URLSearchParams(window.location.search).has("romiLiteHome") ||
      window.localStorage.getItem("romiLiteHome") === "1"
    );
  } catch {
    return false;
  }
}

export function PostAuthenticatedScreen() {
  const { isDesktop } = useResponsive();
  const { isAuthenticated, isAuthReadyForUI } = useAuth();
  const toast = useToast();
  const tabInset = useTabBarInset();
  const scrollRef = useTabScrollToTop();
  // タブ切替（expo-router Tabsはアンマウントしない）/ブラウザタブ非アクティブ時に
  // レーダーの無限アニメを止める（docs/auth-home-oom-diagnosis-v2.md 施策K）。
  const focused = useScreenFocused();
  const { height: windowHeight } = useWindowDimensions();
  const mapMobileHeight = Math.min(Math.max(windowHeight * 0.36, 240), 320);
  const postContext = useScreenContextBar("post");

  const [openItem, setOpenItem] = useState<EncounterItem | null>(null);
  const [openModalVisible, setOpenModalVisible] = useState(false);
  const [reportItem, setReportItem] = useState<EncounterItem | null>(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [liteMode] = useState(isLiteHomeRequested);
  const [radarStageReady, setRadarStageReady] = useState(false);

  // 初期ピークを分散するため、レーダーステージ（地図+マーカー）のマウントを
  // 他の操作が落ち着くまで1tick遅らせる（docs/auth-home-oom-diagnosis-v2.md Phase 0-2）。
  // ★2026-12-21（Expo SDK 58 / React Native 0.88）: InteractionManager は React Native 本体から消えた
  //   （Web の react-native-web には残る）。そのまま呼ぶとネイティブだけログイン後のホームで例外になる。
  //   RN が推す requestIdleCallback（無ければ setTimeout）で同じく「落ち着いてから」にする。
  useEffect(() => {
    if (liteMode) return;
    return scheduleAfterIdle(() => {
      setRadarStageReady(true);
    });
  }, [liteMode]);

  const { data: encounters, refetch, isFetching, isLoading: isLoadingEncounters } = trpc.encounter.list.useQuery(
    { cursor: undefined },
    { enabled: isAuthenticated, refetchInterval: false },
  );

  const { data: livePresence, refetch: refetchPresence } = trpc.presence.list.useQuery(undefined, {
    enabled: isAuthenticated && LIVE_PRESENCE_RADAR_ENABLED,
    // docs/auth-home-oom-diagnosis-v2.md 施策G: モバイルは90秒に延ばしrefetch頻度を下げる。
    refetchInterval: Math.max(LIVE_PRESENCE_PULSE_INTERVAL_MS, isDesktop ? 60_000 : 90_000),
    gcTime: 5 * 60_000,
  });

  const { data: trailPeek } = trpc.zukan.myTrail.useQuery(
    { limit: 1 },
    { enabled: isAuthenticated, staleTime: 60_000, gcTime: 10 * 60_000 },
  );

  const { data: mySignal } = useMySignal();

  const { data: settingsData } = trpc.settings.get.useQuery(undefined, {
    enabled: isAuthenticated,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });
  const isPausing =
    !!settingsData?.locationPausedUntil &&
    new Date(settingsData.locationPausedUntil) > new Date();
  const pausedUntilLabel = isPausing
    ? new Date(settingsData!.locationPausedUntil!).toLocaleTimeString("ja-JP", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const openMutation = trpc.encounter.open.useMutation();
  const reactMutation = trpc.encounter.react.useMutation();
  const blockMutation = trpc.safety.block.useMutation({
    onSuccess: () => {
      refetch();
      // 地図（レーダー）からも即座に消す
      void refetchPresence();
    },
  });
  const reportMutation = trpc.safety.report.useMutation();

  const handleOpen = useCallback(
    (item: EncounterItem) => {
      setOpenItem(item);
      setOpenModalVisible(true);
      if (!item.openedByMe) {
        openMutation.mutate({ encounterId: item.id });
      }
    },
    [openMutation],
  );

  const handleSendStamp = useCallback(
    (encounterId: number, emoji: string) => {
      reactMutation.mutate(
        { encounterId, emoji },
        {
          onSuccess: () => toast.showSuccess(`${emoji} を送りました`),
          onError: () => toast.showError("スタンプの送信に失敗しました"),
        },
      );
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    },
    [reactMutation, toast],
  );

  const handleBlock = useCallback(
    (userId: number) => {
      blockMutation.mutate(
        { userId },
        {
          onSuccess: () => toast.showSuccess("ブロックしました。この相手は表示されなくなります"),
          onError: () => toast.showError("ブロックに失敗しました。時間をおいて再度お試しください"),
        },
      );
    },
    [blockMutation, toast],
  );

  const handleReport = useCallback((item: EncounterItem) => {
    setReportItem(item);
    // 封筒の Modal を閉じた直後に開くので、iOS は閉じ終わるのを待つ（lib/after-modal-dismiss.ts）。
    runAfterModalDismiss(() => setReportModalVisible(true));
  }, []);

  const handleReportSubmit = useCallback(
    (targetUserId: number, encounterId: number, reason: string) => {
      reportMutation.mutate(
        {
          targetUserId,
          encounterId,
          reason: reason as "inappropriate_hitokoto" | "spam" | "harassment" | "other",
        },
        {
          onSuccess: () => toast.showSuccess("通報しました。運営が24時間以内に確認します"),
          onError: () => toast.showError("通報に失敗しました。時間をおいて再度お試しください"),
        },
      );
    },
    [reportMutation, toast],
  );

  // 未開封 / 開封済みに分類
  const unopened = (encounters ?? []).filter((e) => !e.openedByMe);

  const checkedInRecently = useMemo(() => {
    const latest = trailPeek?.locations[0]?.recordedAt;
    if (!latest) return false;
    return Date.now() - new Date(latest).getTime() < 24 * 60 * 60 * 1000;
  }, [trailPeek?.locations]);

  // モバイル実機の OOM 対策: 地図に撒くマーカー数と、同時に動く無限アニメの
  // 本数を上限で絞る。あふれた分は「他N件」の集約チップで示し、全件は下部の
  // シグナル一覧から開封できるため情報自体は失われない（docs/auth-home-lightweight-PLAN.md §5）。
  const MAX_ENVELOPE_MARKERS = isDesktop ? 10 : 4;
  const ANIMATE_ENVELOPE_N = isDesktop ? 4 : 2;
  const MAX_PRESENCE_MARKERS = isDesktop ? 12 : 5;
  const ANIMATE_PRESENCE_N = 3;

  const envelopeMarkers = unopened.slice(0, MAX_ENVELOPE_MARKERS);
  const hiddenEnvelopeCount = unopened.length - envelopeMarkers.length;

  // isSelf を必ず含めた上で上限を適用（自分は常に地図に出す）。
  const presenceAll = LIVE_PRESENCE_RADAR_ENABLED ? (livePresence ?? []) : [];
  const presenceSelf = presenceAll.filter((m) => m.isSelf);
  const presenceOthers = presenceAll.filter((m) => !m.isSelf);
  const presenceMarkers = [...presenceSelf, ...presenceOthers].slice(0, MAX_PRESENCE_MARKERS);
  const hiddenPresenceCount = presenceAll.length - presenceMarkers.length;
  const othersOnMapCount = presenceOthers.length;

  const signalGrid = isAuthenticated ? (
    <LazySignalAccountGrid
      items={(encounters ?? []) as SignalAccountItem[]}
      isDesktop={isDesktop}
      isFetching={isFetching}
      onPressItem={(item) => handleOpen(item as EncounterItem)}
      layout="docked"
      style={styles.signalPanelDocked}
    />
  ) : null;

  // まだ足あとが1件も無い人には、ホームの一番上で「現在地を登録してシェア」を出す。
  // そのときは下の「まだ封筒は届いていません」（チェックイン画面へ）は出さない（同じ導線を2つ並べない）。
  const showFirstCheckinShare = isAuthenticated && shouldShowFirstCheckinShare(trailPeek);
  const firstCheckinCard = showFirstCheckinShare ? <FirstCheckinShareCard /> : null;

  const emptyState = isAuthenticated && !showFirstCheckinShare && !isLoadingEncounters && unopened.length === 0 ? (
    <View style={styles.emptyCard} testID="inbox-empty-card">
      <View style={styles.emptyCardTitleRow}>
        <MaterialIcons name="mail-outline" size={22} color={color.textPrimary} />
        <Text style={styles.emptyCardTitle}>まだ封筒は届いていません</Text>
      </View>
      <Text style={styles.emptyCardText}>
        {checkedInRecently
          ? "今日は記録済みです。また移動したらチェックインを"
          : "まず現在地を記録すると、足あとが残り、すれ違いの判定が始まります"}
      </Text>
      <Pressable
        onPress={() => navigate.toCheckinTab()}
        accessibilityRole="button"
        accessibilityLabel="チェックイン画面へ"
        style={({ pressed }) => [styles.emptyCardButton, pressed && { opacity: 0.92 }]}
      >
        <Text style={styles.emptyCardButtonText}>チェックイン画面へ</Text>
      </Pressable>
    </View>
  ) : null;

  return (
    <PostScreenView
      isDesktop={isDesktop}
      isAuthenticated={isAuthenticated}
      postContext={postContext}
      scrollRef={scrollRef}
      tabInset={tabInset}
      mapMobileHeight={mapMobileHeight}
      liteMode={liteMode}
      radarStageReady={radarStageReady}
      focused={focused}
      envelopeMarkers={envelopeMarkers}
      presenceMarkers={presenceMarkers}
      hiddenEnvelopeCount={hiddenEnvelopeCount}
      hiddenPresenceCount={hiddenPresenceCount}
      othersOnMapCount={othersOnMapCount}
      handleOpen={handleOpen}
      animateEnvelopeN={ANIMATE_ENVELOPE_N}
      animatePresenceN={ANIMATE_PRESENCE_N}
      mySignal={mySignal}
      isPausing={isPausing}
      pausedUntilLabel={pausedUntilLabel}
      unopened={unopened}
      emptyState={<><OshiSearchEntry />{emptyState}</>}
      firstCheckinCard={firstCheckinCard}
      signalGrid={signalGrid}
      openModalVisible={openModalVisible}
      openItem={openItem}
      setOpenModalVisible={setOpenModalVisible}
      refetch={refetch}
      handleSendStamp={handleSendStamp}
      handleBlock={handleBlock}
      handleReport={handleReport}
      reportItem={reportItem}
      reportModalVisible={reportModalVisible}
      setReportModalVisible={setReportModalVisible}
      handleReportSubmit={handleReportSubmit}
    />
  );
}
