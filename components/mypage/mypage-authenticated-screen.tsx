/**
 * マイページ画面
 * 君斗りんくのすれ違ひ通信 MVP
 *
 * - Xアイコン/名前
 * - ひとこと編集（24h表示の説明付き）
 * - ブロックリスト管理（safety.unblock）
 * - ログアウト
 * - 利用規約/プライバシーポリシーリンク（プレースホルダ）
 *
 * 見た目(JSX)は mypage-screen-view.tsx に切り出し済み
 * (refactor-instructions.md Phase 7 Debt #11)。
 */

import { trackFunnel } from "@/lib/funnel-track";
import { View, Text, Platform, Pressable, Alert } from "react-native";
import { showAlert } from "@/lib/web-alert";
import { useState, useCallback, useEffect, useRef } from "react";
import MaterialIcons from "@/lib/icons/material-icons";
import * as Haptics from "expo-haptics";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { useResponsive } from "@/hooks/use-responsive";
import { useAuth } from "@/hooks/use-auth";
import { useTutorial } from "@/lib/tutorial-context";
import { useOnboarding } from "@/features/onboarding/hooks/useOnboarding";
import { trpc } from "@/lib/trpc";
import { SHARE_CARD_TAKE_TIMEOUT_MS, usePrefetchedShareCard } from "@/hooks/use-prefetched-share-card";
import { color } from "@/theme/tokens";
import { navigate, openTwitterShare } from "@/lib/navigation";
import {
  closePreparedSharePopup,
  prepareSharePopup,
  withShareTimeout,
  ShareTimeoutError,
  shareMyLocation,
  type ShareTarget,
} from "@/lib/share";
import { readNoticeEnabled, writeNoticeEnabled } from "@/lib/encounter-notice";
import type { TrailVisibility } from "@/modules/encounter/core/trail-visibility";
import {
  parseCategories,
  type CategoryId,
} from "@/modules/encounter/core/category";
import { useLivePresenceControls } from "@/hooks/use-live-presence";
import { saveFootprintMapConsent } from "@/lib/footprint-map-consent";
import { MypageScreenView } from "@/components/mypage/mypage-screen-view";
import { styles } from "@/components/mypage/mypage-screen-styles";

/** ブロックリストの1行（safety.listBlocks の結果） */
function BlockedUserRow({
  userId,
  name,
  onUnblock,
}: {
  userId: number;
  name: string | null;
  onUnblock: (userId: number) => void;
}) {
  return (
    <View style={styles.blockedRow}>
      <View style={styles.blockedAvatar}>
        <MaterialIcons name="account-circle" size={36} color={color.textMuted} />
      </View>
      <View style={styles.blockedInfo}>
        <Text style={styles.blockedName} numberOfLines={1}>
          {name?.trim() ? name : `ユーザー #${userId}`}
        </Text>
      </View>
      <Pressable
        onPress={() => onUnblock(userId)}
        style={({ pressed }) => [styles.unblockButton, pressed && { opacity: 0.7 }]}
      >
        <Text style={styles.unblockButtonText}>解除</Text>
      </Pressable>
    </View>
  );
}

export function MypageAuthenticatedScreen() {
  const { isDesktop } = useResponsive();
  const { user, logout } = useAuth();
  const tabInset = useTabBarInset();

  const [hitokotoModalVisible, setHitokotoModalVisible] = useState(false);
  const [showBlockList, setShowBlockList] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [switchModalVisible, setSwitchModalVisible] = useState(false);
  // すれちがい到着のお知らせ（端末ローカル設定。既定 ON）
  const [noticeEnabled, setNoticeEnabled] = useState(true);

  useEffect(() => {
    void readNoticeEnabled().then(setNoticeEnabled);
  }, []);

  const handleToggleEncounterNotice = useCallback((next: boolean) => {
    // 先に画面へ反映する（保存失敗でスイッチが固まって見えるのを避ける）
    setNoticeEnabled(next);
    void writeNoticeEnabled(next);
  }, []);
  const [localHitokoto, setLocalHitokoto] = useState("");
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [localCategories, setLocalCategories] = useState<readonly string[]>([]);

  /**
   * ★保存済みの「ひとこと」「属性」を読み直す。
   *
   * auth.me は ctx.user（users テーブルの行そのもの）を返すので、hitokoto も
   * categories もここに既に流れている。専用の読み出し手続きは足さない。
   *
   * ★これが無いと「保存はできるが、画面を開くたび空に見える」状態になる
   *   （実際 localHitokoto は useState("") 固定で、ひとことがずっとそうなっていた）。
   */
  const meQuery = trpc.auth.me.useQuery();
  useEffect(() => {
    const me = meQuery.data;
    if (!me) return;
    setLocalHitokoto(me.hitokoto ?? "");
    setLocalCategories(parseCategories(me.categories));
  }, [meQuery.data]);

  const { resetTutorial } = useTutorial();
  const { resetOnboarding } = useOnboarding();

  // ブロックリスト（2026-11-21: 常に「いません」と出していたプレースホルダを実データにした）
  const blockListQuery = trpc.safety.listBlocks.useQuery(undefined, { enabled: showBlockList });
  const unblockMutation = trpc.safety.unblock.useMutation({
    onSuccess: () => void blockListQuery.refetch(),
  });

  // 現在地シェア。凍結カードはマイページを開いた時点で先に作っておき（下書きでカードを
  // すぐ出すため）、押したら出来上がった /s/<id> を投稿に載せる。
  // いちばん新しい足あとが変わったら（消した・増えた）カードを作り直す（軌跡タブで消したあとに古い場所を見せない）
  const latestTrailQuery = trpc.zukan.myTrail.useQuery({ limit: 1 });
  const latestTrailId = latestTrailQuery.data?.locations?.[0]?.id ?? null;
  const { take: takeShareCard, preview: sharePreview } = usePrefetchedShareCard(
    latestTrailQuery.isFetched,
    latestTrailId,
  );
  const [isSharingCard, setIsSharingCard] = useState(false);
  // 公開ページ（/u/<slug>）を開くときだけ、従来のスラッグを発行する。
  const shareSlugMutation = trpc.ogp.getOrCreateShareSlug.useMutation();

  // 共有サムネの粒度設定（false=市区町村 / true=正確座標）
  const settingsQuery = trpc.settings.get.useQuery();
  const setSharePrecision = trpc.settings.setSharePrecision.useMutation();
  const setTrailVisibility = trpc.settings.setTrailVisibility.useMutation();
  const [sharePrecise, setSharePrecise] = useState(false);
  const [trailVisibility, setTrailVisibilityState] = useState<TrailVisibility>("public");
  /** シェア導線の二重起動ガード(2026-08-04): 連打で空タブが増える/429を誘発するのを防ぐ */
  const shareInFlightRef = useRef(false);
  const {
    liveEnabled,
    toggleLivePresence,
    isPausing,
    isLoading: livePresenceLoading,
    manualCheckIn,
    checkInNow,
    isCheckingIn,
    lastCheckInAt,
    checkInError,
  } = useLivePresenceControls();
  const pauseLocationMutation = trpc.settings.pauseLocation.useMutation({
    onSuccess: () => void settingsQuery.refetch(),
  });
  const resumeLocationMutation = trpc.settings.resume.useMutation({
    onSuccess: () => void settingsQuery.refetch(),
  });
  const pausedUntilLabel = isPausing && settingsQuery.data?.locationPausedUntil
    ? new Date(settingsQuery.data.locationPausedUntil).toLocaleTimeString("ja-JP", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  useEffect(() => {
    if (settingsQuery.data) {
      setSharePrecise(settingsQuery.data.shareLocationPrecise ?? false);
      const vis = settingsQuery.data.trailVisibility;
      if (
        vis === "private" ||
        vis === "link" ||
        vis === "acquaintance" ||
        vis === "public"
      ) {
        setTrailVisibilityState(vis);
      }
    }
  }, [settingsQuery.data]);

  /**
   * ひとことは X にポストする（2026-11-12）。アプリには保存・表示しない。
   * すれ違った相手は封筒の「最新ポストを X で見る」から読みに来る＝X を見に行くきっかけ。
   */
  const handleHitokotoSave = useCallback((text: string) => {
    const body = text.trim();
    if (!body) return;
    void openTwitterShare(`${body}\n#すれ違ひ通信`, "https://surechigai.kimito.link");
  }, []);

  const updateCategories = trpc.encounter.updateCategories.useMutation({
    onSuccess: () => {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    },
  });

  const handleCategoriesSave = useCallback(
    (ids: CategoryId[]) => {
      const prev = localCategories;
      // 先に画面へ反映する（保存待ちで選んだものが消えて見えるのを避ける）
      setLocalCategories(ids);
      updateCategories.mutate(
        { categories: ids },
        {
          onError: (err) => {
            // ★失敗したら元に戻す。保存できていないのに保存済みに見せない
            setLocalCategories(prev);
            showAlert("エラー", err.message || "属性の保存に失敗しました");
          },
        },
      );
    },
    [localCategories, updateCategories],
  );

  const handleUnblock = useCallback(
    (userId: number) => {
      unblockMutation.mutate(
        { userId },
        {
          // 失敗を黙らない（2026-12-23: 押しても何も起きないように見えていた）。
          // Alert.alert は Web では何も出さないので showAlert（Web は window.alert）を使う。
          onError: () => showAlert("エラー", "ブロックの解除に失敗しました。時間をおいて再度お試しください。"),
        },
      );
    },
    [unblockMutation],
  );

  const handleShareLocation = useCallback(async (target: ShareTarget = "x") => {
    // 連打ガード: 前回のシェアが飛んでいる間の再タップを弾く（空タブ増殖・429の誘発を防ぐ）
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    setIsSharingCard(true);

    const sharePopup = prepareSharePopup();
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    try {
      // タイムアウト必須: 「遅い」だけだと catch に来ず空タブが about:blank のまま残る
      const res = await withShareTimeout(takeShareCard(), SHARE_CARD_TAKE_TIMEOUT_MS);
      // ★足あとが無いと地図カードを作れない（紺の既定画像になる＝OGP 仕様違反）。シェアせず記録へ案内する。
      if (res.hasLocation === false) {
        closePreparedSharePopup(sharePopup);
        Alert.alert("まだ足あとがありません", "現在地を記録すると、地図カードでシェアできます。", [
          { text: "あとで", style: "cancel" },
          { text: "現在地を記録する", onPress: () => navigate.toCheckinTab() },
        ]);
        return;
      }
      const areaLabel = res.areaLabel ?? undefined;
      const shared = await shareMyLocation(res.url, areaLabel, {
        popup: sharePopup,
        target,
      });
      if (shared) trackFunnel("map_share", "mypage");
      if (!shared) {
        const where = target === "threads" ? "Threads" : "X";
        Alert.alert(
          "エラー",
          `${where}の投稿画面を開けませんでした。ポップアップ許可を確認してください。`,
        );
      }
    } catch (err) {
      closePreparedSharePopup(sharePopup);
      Alert.alert(
        "エラー",
        err instanceof ShareTimeoutError
          ? "共有リンクの作成に時間がかかっています。電波の良い場所で再度お試しください。"
          : "共有リンクの作成に失敗しました。時間をおいて再度お試しください。",
      );
    } finally {
      shareInFlightRef.current = false;
      setIsSharingCard(false);
    }
  }, [takeShareCard]);

  const handleTogglePrecision = useCallback(
    (next: boolean) => {
      setSharePrecise(next);
      setSharePrecision.mutate(
        { precise: next },
        {
          onError: () => {
            setSharePrecise(!next);
            showAlert("エラー", "設定の保存に失敗しました。時間をおいて再度お試しください。");
          },
        },
      );
    },
    [setSharePrecision],
  );

  const handleSelectTrailVisibility = useCallback(
    (next: TrailVisibility) => {
      const prev = trailVisibility;
      setTrailVisibilityState(next);
      setTrailVisibility.mutate(
        { visibility: next },
        {
          onSuccess: () => {
            // 以後のチェックインの足あとも、この選択に合わせる（lib/footprint-map-consent.ts）
            void saveFootprintMapConsent(next === "private" ? "private" : "public");
          },
          onError: () => {
            setTrailVisibilityState(prev);
            showAlert("エラー", "公開範囲の保存に失敗しました。時間をおいて再度お試しください。");
          },
        },
      );
    },
    [setTrailVisibility, trailVisibility],
  );

  const handleLogout = useCallback(async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    await logout();
    navigate.toHome();
  }, [logout]);

  const handlePauseLocation = useCallback(
    (hours: number) => {
      pauseLocationMutation.mutate(
        { hours },
        { onError: () => showAlert("エラー", "一時停止に失敗しました。時間をおいて再度お試しください。") },
      );
    },
    [pauseLocationMutation],
  );

  const handleResumeLocation = useCallback(() => {
    resumeLocationMutation.mutate(undefined, {
      onError: () => showAlert("エラー", "再開に失敗しました。時間をおいて再度お試しください。"),
    });
  }, [resumeLocationMutation]);

  const handleViewPublicPage = useCallback(async () => {
    // シェアと同じ mutation を使うので同じガードを掛ける。ここを素の await にすると
    // 「失敗ではなく遅い/返らない」ときボタンが「準備中…」のまま永久に固まる
    // （catch にも来ない）。2026-08-04 にシェア側で直した地雷と同型。
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    try {
      const res = await withShareTimeout(shareSlugMutation.mutateAsync());
      navigate.toPublicTrail(res.slug);
    } catch (err) {
      Alert.alert(
        "エラー",
        err instanceof ShareTimeoutError
          ? "公開ページの取得に時間がかかっています。電波の良い場所で再度お試しください。"
          : "公開ページの取得に失敗しました。時間をおいて再度お試しください。",
      );
    } finally {
      shareInFlightRef.current = false;
    }
  }, [shareSlugMutation]);

  if (!user) {
    return null;
  }


  return (
    <MypageScreenView
      isDesktop={isDesktop}
      user={user}
      tabInset={tabInset}
      isSharing={isSharingCard || shareSlugMutation.isPending}
      handleViewPublicPage={handleViewPublicPage}
      handleShareLocation={handleShareLocation}
      sharePreview={sharePreview}
      settingsOpen={settingsOpen}
      switchModalVisible={switchModalVisible}
      setSwitchModalVisible={setSwitchModalVisible}
      setSettingsOpen={setSettingsOpen}
      sharePrecise={sharePrecise}
      handleTogglePrecision={handleTogglePrecision}
      settingsLoading={settingsQuery.isLoading}
      isSetSharePrecisionPending={setSharePrecision.isPending}
      isPausing={isPausing}
      noticeEnabled={noticeEnabled}
      onToggleEncounterNotice={handleToggleEncounterNotice}
      liveEnabled={liveEnabled}
      toggleLivePresence={toggleLivePresence}
      livePresenceLoading={livePresenceLoading}
      liveManual={{ manualCheckIn, checkInNow, isCheckingIn, lastCheckInAt, checkInError }}
      trailVisibility={trailVisibility}
      handleSelectTrailVisibility={handleSelectTrailVisibility}
      isSetTrailVisibilityPending={setTrailVisibility.isPending}
      pausedUntilLabel={pausedUntilLabel}
      isPauseOrResumePending={
        pauseLocationMutation.isPending || resumeLocationMutation.isPending
      }
      handlePauseLocation={handlePauseLocation}
      handleResumeLocation={handleResumeLocation}
      hitokotoModalVisible={hitokotoModalVisible}
      setHitokotoModalVisible={setHitokotoModalVisible}
      localHitokoto={localHitokoto}
      handleHitokotoSave={handleHitokotoSave}
      categories={localCategories}
      categoryModalVisible={categoryModalVisible}
      setCategoryModalVisible={setCategoryModalVisible}
      handleCategoriesSave={handleCategoriesSave}
      showBlockList={showBlockList}
      blockListBody={
        blockListQuery.isLoading ? (
          <Text style={styles.blockListEmpty}>読み込み中…</Text>
        ) : blockListQuery.data && blockListQuery.data.length > 0 ? (
          <>
            {blockListQuery.data.map((b) => (
              <BlockedUserRow key={b.userId} userId={b.userId} name={b.name} onUnblock={handleUnblock} />
            ))}
          </>
        ) : (
          <Text style={styles.blockListEmpty}>ブロックしているユーザーはいません</Text>
        )
      }
      setShowBlockList={setShowBlockList}
      resetTutorial={resetTutorial}
      resetOnboarding={resetOnboarding}
      handleLogout={handleLogout}
    />
  );
}
