/**
 * チェックイン画面
 * 君斗りんくのすれ違ひ通信 MVP
 *
 * - 大きなチェックインボタン
 * - Web: navigator.geolocation / Native: expo-location
 * - encounter.checkIn 呼び出し → 結果演出
 * - 位置一時停止トグル（settings.pauseLocation / resume）
 * - 未ログイン時: X ログイン誘導
 */

import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { trackFunnel } from "@/lib/funnel-track";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import {
  readFootprintMapConsent,
  saveFootprintMapConsent,
  type FootprintMapConsent,
} from "@/lib/footprint-map-consent";
import { LIVE_PRESENCE_MANUAL_CHECKIN } from "@/lib/live-presence-manual";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useFocusEffect } from "expo-router/react-navigation";
import { watchCheckinInTrail } from "@/lib/checkin-deleted-guard";
import { router, useLocalSearchParams } from "expo-router";
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withRepeat,
  Easing,
  cancelAnimation,
} from "react-native-reanimated";
import MaterialIcons from "@/lib/icons/material-icons";
import * as Haptics from "expo-haptics";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { useResponsive } from "@/hooks/use-responsive";
import { useAuth } from "@/hooks/use-auth";
import { getAuthToken } from "@/lib/auth-token";
import { sendHubSummary } from "@/lib/kimito-link-urls";
import { trpc } from "@/lib/trpc";
import { SHARE_CARD_TAKE_TIMEOUT_MS, usePrefetchedShareCard } from "@/hooks/use-prefetched-share-card";
import { color, palette, contentMaxWidth, CHECKIN_STICKY_DOCK_HEIGHT, CHECKIN_MOBILE_WEB_CHROME } from "@/theme/tokens";
import { computeCheckinScrollBottomInset } from "@/lib/layout/responsive-layout";
import type { TrailPoint } from "@/lib/map/tile-geo";
import { NavigateToPlaceButton } from "@/components/molecules/navigate-to-place-button";
import { type SponsorCardData } from "@/components/molecules/sponsor-card";
import { CheckinScreenView } from "@/components/checkin/checkin-screen-view";
import {
  closePreparedSharePopup,
  prepareSharePopup,
  withShareTimeout,
  ShareTimeoutError,
  shareMyLocation,
  copyShareLinkForInstagram,
  type ShareTarget,
  type ShareKind,
} from "@/lib/share";
import type { RoadReportKind } from "@/modules/encounter/core/road-report";
import { useToast } from "@/components/atoms/toast";
import { resolveCheckinErrorMessage } from "@/components/checkin/resolve-checkin-error-message";
import { isDesktopWeb } from "@/lib/get-current-location";
import {
  acquireCheckinLocation,
  canStartWebCheckinWarmup,
  formatCheckinAccuracy,
  startWebCheckinWarmup,
  type CheckinFix,
} from "@/lib/checkin-location-session";
// ★座標が実数かの判定は既存の正本を使う（依存ゼロ。新しい検証関数を作らない）。
import { assertFiniteLatLng } from "@/modules/encounter/core/lat-lng";
// ★協賛の表示頻度は lib/sponsor-frequency.ts が正本。ここで自前に持たない
//   （2026-09-14: 同じ実装をこのファイルにコピーして持っていたのを解消した。
//    正本は sponsor-slot.tsx が既に使っており、こちらだけ取り残されていた）。
import {
  SPONSOR_CLIENT_CAP,
  canRequestSponsorCard,
  rememberSponsorCardDisplay,
} from "@/lib/sponsor-frequency";
import { hasCompletedPostLoginLocationIntro } from "@/features/onboarding/components/PostLoginLocationIntro";

type CheckinState = "idle" | "loading" | "adjust" | "success" | "error" | "zero";
type LoadingPhase = "locating" | "saving";
const RETRY_FIX_MAX_AGE_MS = 60_000;

/**
 * 足あと（チェックインした場所）をほかの人の地図に出すかを聞く（iOS・初回のみ）。
 * 2026-11-21 build 556 却下 5.1.2(i)「地図に位置を出すことの許可を求め、断る選択肢を用意すること」。
 * ★Modal ではなく Alert（iOS で Modal 連鎖が無反応になった前科: lib/after-modal-dismiss.ts）。
 */
function askFootprintMapConsent(): Promise<FootprintMapConsent> {
  return new Promise((resolve) => {
    Alert.alert(
      "チェックインした場所を地図に出しますか？",
      "許可すると、チェックインした場所（正確な位置）があなたの足あととして、ほかのユーザーが見られる地図に表示されます。" +
        "地図に出るのは、あなたがチェックインボタンを押したときだけです。\n\n" +
        "許可しない場合も、足あとは自分だけが見られる形で記録できます。マイページの「軌跡の公開範囲」でいつでも変えられます。",
      [
        { text: "許可しない", style: "cancel", onPress: () => resolve("private") },
        { text: "許可する", onPress: () => resolve("public") },
      ],
      { cancelable: false },
    );
  });
}

export default function CheckinAuthenticatedScreen() {
  // ===========================================================================
  // 1. 環境・認証（画面幅、ログイン状態、タブバーの余白）
  // ===========================================================================
  const { isDesktop, isMobile } = useResponsive();
  const { isAuthenticated, user } = useAuth();
  const tabInset = useTabBarInset();

  // ===========================================================================
  // 2. 画面の状態
  //    state が画面全体の見た目を決める（idle→loading→success / adjust / error / zero）。
  //    checkin* は「今いる場所」の確定値で、チェックイン成功時にまとめて埋まる。
  // ===========================================================================
  const [state, setState] = useState<CheckinState>("idle");
  const [loadingPhase, setLoadingPhase] = useState<LoadingPhase>("locating");
  const [newCount, setNewCount] = useState(0);
  const [checkinLocationName, setCheckinLocationName] = useState<string | null>(null);
  const [checkinMunicipality, setCheckinMunicipality] = useState<string | null>(null);
  const [checkinPrefecture, setCheckinPrefecture] = useState<string | null>(null);
  const [checkinAddress, setCheckinAddress] = useState<string | null>(null);
  const [checkinLatLng, setCheckinLatLng] = useState<{lat: number, lng: number} | null>(null);
  const [checkinAccuracyM, setCheckinAccuracyM] = useState<number | null>(null);
  const [checkinLocationId, setCheckinLocationId] = useState<number | null>(null);
  const [fixedMapCenter, setFixedMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  /** 429発生時にサーバーから受け取った待機秒数(初期値、不変)。カウントダウン表示のトリガー */
  const [retryAfterSec, setRetryAfterSec] = useState<number | null>(null);
  /** カウントダウン表示用の残り秒数(1秒毎にデクリメント) */
  const [remainingRetrySec, setRemainingRetrySec] = useState(0);
  const [isPausing, setIsPausing] = useState(false);
  const [showLocationIntro, setShowLocationIntro] = useState(false);
  const [canRequestSponsor, setCanRequestSponsor] = useState(canRequestSponsorCard);
  const skipLocationIntroRef = useRef(false);
  const prewarmedFixRef = useRef<CheckinFix | null>(null);
  const lastFixRef = useRef<CheckinFix | null>(null);
  const activeLocationAbortRef = useRef<AbortController | null>(null);
  /** 二重起動ガード(P2-3): stateの非同期反映を待たず同期で連打を弾く(二重INSERT/429対策) */
  const checkinInFlightRef = useRef(false);
  /** シェア導線の二重起動ガード(2026-08-04): 連打で空タブが増える/429を誘発するのを防ぐ */
  const shareInFlightRef = useRef(false);
  const displayedSponsorKeyRef = useRef<string | null>(null);
  // 二次的な設定・説明は折りたたみ（主役をファーストビューに集約するため）
  const [showSettings, setShowSettings] = useState(false);
  const utils = trpc.useUtils();
  const { showError, showToast } = useToast();

  // 通りの名前（2026-12-29）。チェックインが保存できたら1回だけ聞く。
  // チェックイン本体と分けているのは、地図の公開サーバーの間隔待ち（1回/秒）でチェックインを遅くしないため。
  // 名前が無い・取れないときは null のまま（画面は町名だけ。名前は作らない）。
  const { mutateAsync: fetchStreetName } = trpc.encounter.streetName.useMutation();
  const [checkinStreetName, setCheckinStreetName] = useState<string | null>(null);
  useEffect(() => {
    setCheckinStreetName(null);
    if (checkinLocationId == null || checkinLocationId <= 0) return;
    let cancelled = false;
    fetchStreetName({ locationId: checkinLocationId })
      .then((res) => {
        if (cancelled || !res.roadName) return;
        setCheckinStreetName(res.roadName);
        void utils.zukan.myTrail.invalidate();
      })
      .catch(() => {
        // 通り名は付け足しの情報。取れなくてもチェックインの完了表示はそのまま
      });
    return () => {
      cancelled = true;
    };
  }, [checkinLocationId, fetchStreetName, utils]);

  // ===========================================================================
  // 3. シェア導線（X / Threads / Instagram）
  //    押した時点で凍結カードを作り、/s/<id> が返ってから投稿画面を開く。
  // ===========================================================================
  // カードはチェックイン完了の時点で先に作っておく（下書きでカードをすぐ出すため）。
  // isCheckinComplete はこの下で定義されるので、state から同じ条件を組む。
  const { take: takeShareCard, preview: sharePreview } = usePrefetchedShareCard(
    isAuthenticated && (state === "success" || state === "zero"),
  );
  const [isSharing, setIsSharing] = useState(false);
  // ホームの「現在地を登録してシェア」（初めての人向け）から来たときは、
  // いつもの「〇〇にいるよ」の代わりに「すれ違ひ通信参加したよ！」で下書きを開く。
  // 画像・リンクは同じ地図カード（CLAUDE.md 0.7）。次のチェックインからは通常に戻す。
  const [joinMode, setJoinMode] = useState(false);
  const handleShareLocation = useCallback(async (target: ShareTarget = "x", requestedKind: ShareKind = "here", roadKind?: RoadReportKind) => {
    const kind: ShareKind = joinMode && requestedKind === "here" ? "join" : requestedKind;
    // 連打ガード: 前回のシェアが飛んでいる間に再タップされると、空タブが増える上に
    // 共有リンク発行が重なって 429 を誘発する（連続シェアで固まる報告の一因）。
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    setIsSharing(true);

    const sharePopup = prepareSharePopup();
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    try {
      // タイムアウト必須: 失敗ではなく「遅い」だけだと catch に来ず、
      // 空タブが about:blank のまま永久に残る。
      const res = await withShareTimeout(takeShareCard(), SHARE_CARD_TAKE_TIMEOUT_MS);
      const areaLabel =
        res.areaLabel ?? checkinMunicipality ?? checkinPrefecture ?? undefined;
      const shared = await shareMyLocation(res.url, areaLabel, {
        popup: sharePopup,
        target,
        kind,
        roadKind,
        streetName: checkinStreetName,
      });
      if (shared) trackFunnel("map_share", "checkin");
      if (!shared) {
        const where = target === "threads" ? "Threads" : "X";
        showError(`${where}の投稿画面を開けませんでした。ポップアップ許可を確認してください。`);
      }
    } catch (err) {
      closePreparedSharePopup(sharePopup);
      showError(
        err instanceof ShareTimeoutError
          ? "共有リンクの作成に時間がかかっています。電波の良い場所で再度お試しください。"
          : "共有リンクの作成に失敗しました。時間をおいて再度お試しください。",
      );
    } finally {
      shareInFlightRef.current = false;
      setIsSharing(false);
    }
  }, [takeShareCard, showError, checkinMunicipality, checkinPrefecture, joinMode, checkinStreetName]);

  // 道の状況（渋滞・通行止めなど）。地図への記録と X の下書きを同時に始める。
  // ★X のポップアップはタップと同じ同期処理で開く必要があるので、記録の完了は待たない
  //   （記録に失敗しても X には投稿できる。地図のピンが出ないだけ）。
  const createRoadReport = trpc.roadReport.create.useMutation();
  const [reportedRoadKind, setReportedRoadKind] = useState<RoadReportKind | null>(null);
  useEffect(() => {
    setReportedRoadKind(null);
  }, [checkinLocationId]);
  const handleShareRoad = useCallback(
    (roadKind: RoadReportKind) => {
      if (checkinLocationId != null) {
        createRoadReport.mutate(
          { locationId: checkinLocationId, kind: roadKind },
          {
            onSuccess: (res) => {
              if (res.ok) {
                setReportedRoadKind(roadKind);
                void utils.roadReport.recent.invalidate();
              }
            },
          },
        );
      }
      void handleShareLocation("x", "road", roadKind);
    },
    [checkinLocationId, createRoadReport, handleShareLocation, utils],
  );

  /**
   * Instagram 用にリンクをコピーする。
   *
   * Instagram には Web Intent が無く、フィード本文のURLはリンクにならない仕様なので
   * X/Threads のような「投稿画面を開く」導線は作れない。手貼りしてもらう。
   */
  const handleCopyInstagramLink = useCallback(async () => {
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    try {
      const res = await withShareTimeout(takeShareCard(), SHARE_CARD_TAKE_TIMEOUT_MS);
      const areaLabel =
        res.areaLabel ?? checkinMunicipality ?? checkinPrefecture ?? undefined;
      const copied = await copyShareLinkForInstagram(res.url, areaLabel, checkinStreetName);
      if (copied) {
        showToast(
          "リンクをコピーしました。Instagramに貼り付けてください",
          "success",
          4000,
        );
      } else {
        showError("コピーできませんでした。もう一度お試しください。");
      }
    } catch {
      showError("共有リンクの作成に失敗しました。時間をおいて再度お試しください。");
    } finally {
      shareInFlightRef.current = false;
    }
  }, [takeShareCard, showError, showToast, checkinMunicipality, checkinPrefecture, checkinStreetName]);

  // アニメーション
  const scale = useSharedValue(1);
  const pulse = useSharedValue(1);

  // マップ用アニメーション
  const mapScale = useSharedValue(0.9);
  const mapOpacity = useSharedValue(0.8);

  // 測位中の無限パルスは画面離脱時に必ず止める（地雷2: cleanup漏れ対策）
  useEffect(() => {
    return () => {
      cancelAnimation(pulse);
      activeLocationAbortRef.current?.abort();
    };
  }, [pulse]);

  // 429発生時のリトライ待機カウントダウン。state==="error"かつretryAfterSecがある間だけ動く
  useEffect(() => {
    if (state !== "error" || retryAfterSec == null) {
      setRemainingRetrySec(0);
      return;
    }
    setRemainingRetrySec(retryAfterSec);
    const interval = setInterval(() => {
      setRemainingRetrySec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [state, retryAfterSec]);

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: 1 - (pulse.value - 1) * 3,
  }));

  const mapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: mapScale.value }],
    opacity: mapOpacity.value,
  }));

  const checkIn = trpc.encounter.checkIn.useMutation();
  /** iOS: チェックインしたときだけ、ほかの人の地図（レーダー）に1回出す（lib/live-presence-manual.ts） */
  const presencePulse = trpc.presence.pulse.useMutation({
    onSuccess: () => void utils.presence.list.invalidate(),
  });
  const setTrailVisibilityMutation = trpc.settings.setTrailVisibility.useMutation();
  /** iOS: 足あとを地図に出すかの本人の答え。null は未回答（初回チェックイン前に聞く） */
  const footprintConsentRef = useRef<FootprintMapConsent | null>(null);
  const pauseLocation = trpc.settings.pauseLocation.useMutation();
  const resumeLocation = trpc.settings.resume.useMutation();
  const trackSponsor = trpc.ads.track.useMutation();
  const settingsQuery = trpc.settings.get.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const isDesktopBrowser = Platform.OS === "web" && isDesktopWeb();

  const { data: trailData } = trpc.zukan.myTrail.useQuery({ limit: 10 }, {
    enabled: isAuthenticated,
  });
  const latestLocation = trailData?.locations?.[0];

  // 完了画面の足あとが軌跡タブで消されたら、完了画面を閉じて記録の前に戻す（lib/checkin-deleted-guard.ts）
  const checkinSeenInTrailRef = useRef(false);
  useEffect(() => {
    checkinSeenInTrailRef.current = false;
  }, [checkinLocationId]);
  useEffect(() => {
    if (state !== "success" && state !== "zero") return;
    const watch = watchCheckinInTrail(
      checkinLocationId,
      trailData?.locations?.map((loc) => loc.id),
      checkinSeenInTrailRef.current,
    );
    checkinSeenInTrailRef.current = watch.seen;
    if (!watch.deleted) return;
    setState("idle");
    setCheckinLocationId(null);
    setCheckinLatLng(null);
  }, [state, checkinLocationId, trailData]);

  const preciseAnchors = useMemo(
    () =>
      (trailData?.locations ?? [])
        .filter((loc) => loc.lat != null && loc.lng != null && loc.accuracyM != null)
        .map((loc) => ({
          lat: loc.lat,
          lng: loc.lng,
          accuracyM: loc.accuracyM,
          recordedAt: loc.recordedAt,
        })),
    [trailData],
  );

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "web") return undefined;

      let canceled = false;
      let warmupSession: { stop: () => void } | null = null;

      void canStartWebCheckinWarmup().then((canStart) => {
        if (canceled || !canStart) return;
        warmupSession = startWebCheckinWarmup({
          preciseAnchors,
          onProgress: (best) => {
            prewarmedFixRef.current = best;
          },
        });
      });

      return () => {
        canceled = true;
        warmupSession?.stop();
      };
    }, [preciseAnchors]),
  );

  // 設定が変わったら isPausing を同期
  useEffect(() => {
    const data = settingsQuery.data;
    if (data?.locationPausedUntil && new Date(data.locationPausedUntil) > new Date()) {
      setIsPausing(true);
    } else {
      setIsPausing(false);
    }
  }, [settingsQuery.data]);

  const handleMapPinAdjust = useCallback((coords: { lat: number; lng: number }) => {
    // ★受け取った座標を無検査で state と ref に書いていた（2026-09-01 修正）。
    //   地図側が NaN を出すと、直前まで正しかった座標まで上書きされて保存に流れる。
    //   ★汚さないことが大事: ここで捨てれば、直前の正しい位置がそのまま残る。
    const safe = assertFiniteLatLng(coords.lat, coords.lng);
    if (!safe) return;

    setCheckinLatLng(safe);
    setCheckinAccuracyM(8);
    lastFixRef.current = { lat: safe.lat, lng: safe.lng, accuracy: 8, observedAt: Date.now() };
  }, []);

  // ===========================================================================
  // 4. チェックイン本体
  //    位置を取る → 保存する → 結果演出、の順に進む。
  //    performCheckinSave: 座標が確定した後の保存とすれ違い判定
  //    performLocateAndCheckin: 位置取得から保存までの一連（ボタン押下の入口）
  //    confirmAdjustedCheckin: 地図でピンを直した後の確定
  // ===========================================================================
  const performCheckinSave = useCallback(
    async (pos: { lat: number; lng: number; accuracy?: number }) => {
      setLoadingPhase("saving");

      let result;
      try {
        result = await checkIn.mutateAsync({
          lat: pos.lat,
          lng: pos.lng,
          accuracy: pos.accuracy,
          ...(footprintConsentRef.current === "private" ? { visibility: "private" as const } : {}),
        });
      } catch (err) {
        console.error("[checkin] checkIn.mutateAsync failed:", err);
        throw err;
      }

      // 肯定形判定: 保存が確定(saved===true)した時だけ成功。
      // saved欠落レスポンス(DB未接続・一時停止等の旧「無言成功」形)が将来紛れ込んでも完了UIに誤進行しない(P0-1)
      if (result.saved !== true) {
        throw new Error("足あとを保存できませんでした。もう一度送ってください");
      }

      // ★iOS: 居場所の公開を許可している人だけ、この手動チェックインの位置を地図に1回出す。
      //   自動では出さない（2026-11-21 build 556 却下 5.1.2(i)）。送れなくてもチェックイン自体は完了扱い。
      if (LIVE_PRESENCE_MANUAL_CHECKIN && settingsQuery.data?.livePresenceEnabled) {
        presencePulse.mutate({ lat: result.lat, lng: result.lng, accuracy: pos.accuracy });
      }

      const locName = result.prefecture
        ? `${result.prefecture}${result.municipality || ""}${result.areaName ? ` ${result.areaName}` : ""}`
        : null;
      setCheckinLocationName(locName);
      setCheckinMunicipality(result.municipality ?? null);
      setCheckinPrefecture(result.prefecture ?? null);
      setCheckinAddress(result.address ?? null);
      setCheckinLatLng({ lat: result.lat, lng: result.lng });
      setCheckinAccuracyM(pos.accuracy ?? null);
      setCheckinLocationId(result.locationId ?? null);

      const latestLabel = [result.prefecture, result.municipality].filter(Boolean).join(" ") || null;
      utils.dashboard.mySignal.setData(undefined, (old) =>
        old
          ? {
              ...old,
              checkedInToday: true,
              latestPlaceLabel: latestLabel,
              latestRecordedAt: new Date(),
              trailCount: old.trailCount + 1,
            }
          : old,
      );

      const optimisticRecordedAt = new Date();
      const optimisticLocation = {
        id: -optimisticRecordedAt.getTime(),
        h3R8: "",
        latGrid: result.lat,
        lngGrid: result.lng,
        lat: result.lat,
        lng: result.lng,
        accuracyM: pos.accuracy ?? null,
        municipality: result.municipality,
        prefecture: result.prefecture,
        address: result.address ?? null,
        roadName: null,
        recordedAt: optimisticRecordedAt,
        visibility: "public" as const,
        // チェックイン直後はメモ未入力（あとから FootprintSheet で書ける）
        placeName: null,
        note: null,
        noteUpdatedAt: null,
      };
      for (const limit of [1, 10, 120, 500] as const) {
        utils.zukan.myTrail.setData({ limit }, (old) => ({
          locations: [optimisticLocation, ...(old?.locations ?? [])],
        }));
      }
      utils.zukan.myAreas.setData(undefined, (old) => {
        if (!old || !result.prefecture) return old;
        const visited = [...old.visited];
        const idx = visited.findIndex((v) => v.prefecture === result.prefecture);
        if (idx >= 0) {
          visited[idx] = {
            ...visited[idx]!,
            visitCount: visited[idx]!.visitCount + 1,
            lastVisitedAt: optimisticRecordedAt,
            municipality: result.municipality ?? visited[idx]!.municipality,
          };
        } else {
          visited.unshift({
            prefecture: result.prefecture,
            municipality: result.municipality,
            visitCount: 1,
            lastVisitedAt: optimisticRecordedAt,
            firstVisitedAt: optimisticRecordedAt,
          });
        }
        return { ...old, visited };
      });

      // ★完了画面は保存が確定した時点で出す（下の読み直しを待たない）。
      //   2026-12-29 iOS 1.0.7 試用版の実機録画: ヘッダーは「最新: 長野県 岡谷市」に変わったのに、
      //   ボタンは 5 秒以上「足あとを刻んでいます…」のままだった。5 つの読み直しが 1 本の batch で
      //   返るまで（いちばん遅いものまで・通信の切れ目では終わりが無い）完了を出していなかったため。
      //   楽観的更新は上で済んでいるので、読み直しは裏で走らせる。
      void Promise.allSettled([
        utils.encounter.list.invalidate(),
        utils.zukan.myAreas.invalidate(),
        utils.zukan.myTrail.invalidate(),
        utils.zukan.searchCreators.invalidate(),
        utils.settings.get.invalidate(),
        utils.dashboard.mySignal.invalidate(),
      ]).then(() => {
        // ★kimito.link のハブへ利用サマリを送る（best-effort・2026-09-23）。
        //
        //   ここ以外に置けない理由:
        //     checkIn のレスポンス（encounter.ts:274）は newEncounters＝**増分**しか返さず、
        //     :371-381 の楽観的更新も encounterPartnerCount / visitedPrefectureCount を
        //     触らない。つまり invalidate が終わるまで、この2つは**前回の古い値**のまま。
        //     ＝ 確定値が手に入るのは、直上の allSettled を抜けたこの地点だけ。
        //
        //   ★await しない: ハブが遅くてもチェックインの完了演出を遅らせない
        //     （lib/ogp/warm-og-image.ts:40-47 と同じ判断。未解決 Promise で
        //      レスポンスが詰まった 2026-07-31 の実機障害が理由）。
        //   ★結果を画面に出さない: 記録はおまけ。本業を巻き添えにしない。
        //   ★allSettled は invalidate 失敗でもここへ来る。その場合 getData() は
        //     古い値を返すが、送信側が前回値と同じなら送らないので実害は小さい。
        //   ★state==="success" を条件にしない: すれ違い0人（zero）でも保存は済んでいる。
        const hubSignal = utils.dashboard.mySignal.getData();
        void sendHubSummary(
          {
            encounterPartnerCount: hubSignal?.encounterPartnerCount,
            visitedPrefectureCount: hubSignal?.visitedPrefectureCount,
            latestRecordedAt: hubSignal?.latestRecordedAt,
          },
          getAuthToken,
        );
      });

      pulse.value = withTiming(1);

      mapScale.value = withSpring(1, { damping: 12 });
      mapOpacity.value = withTiming(1, { duration: 300 });

      if (result.newEncounters > 0) {
        lastFixRef.current = null;
        setState("success");
        setNewCount(result.newEncounters);

        if (Platform.OS !== "web") {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setTimeout(() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }, 180);
        }
      } else {
        lastFixRef.current = null;
        setState("zero");

        if (Platform.OS !== "web") {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    },
    [checkIn, utils, pulse, mapScale, mapOpacity, presencePulse, settingsQuery.data?.livePresenceEnabled],
  );

  /** 測位して adjust または success/zero へ進む（state="adjust" の再測位からも呼ばれる） */
  const performLocateAndCheckin = useCallback(async () => {
    if (checkinInFlightRef.current) return;
    checkinInFlightRef.current = true;

    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }

    scale.value = withSequence(
      withSpring(0.92, { duration: 100 }),
      withSpring(1.05, { duration: 150 }),
      withSpring(1, { duration: 100 }),
    );

    setState("loading");
    setLoadingPhase("locating");
    setErrorMsg("");
    setRetryAfterSec(null);

    pulse.value = withRepeat(
      withSequence(
        withTiming(1.5, { duration: 600, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 400 }),
      ),
      -1,
    );

    /* controllerをtry外で持つ: catchでは「自分のセッション」だけをabortする(P1-6)。
       refを介したabortだと、旧セッションのcatchが並行開始した新セッションを巻き添えにする */
    let controller: AbortController | null = null;
    try {
      const authToken = await getAuthToken();
      if (!authToken) {
        throw new Error("ログインセッションを確認できません。もう一度Xログインしてください");
      }

      const retryFix =
        state === "error" &&
        lastFixRef.current &&
        Date.now() - lastFixRef.current.observedAt >= 0 &&
        Date.now() - lastFixRef.current.observedAt < RETRY_FIX_MAX_AGE_MS
          ? lastFixRef.current
          : null;

      activeLocationAbortRef.current?.abort();
      controller = new AbortController();
      activeLocationAbortRef.current = controller;

      const locationResultPromise = retryFix
        ? Promise.resolve({ kind: "accepted" as const, fix: retryFix })
        : acquireCheckinLocation({
            preciseAnchors,
            prewarmedFix: prewarmedFixRef.current,
            signal: controller.signal,
            onProgress: (best) => {
              setCheckinLatLng({ lat: best.lat, lng: best.lng });
              setCheckinAccuracyM(best.accuracy ?? null);
              setFixedMapCenter({ lat: best.lat, lng: best.lng });
            },
          });

      const locationResult = await locationResultPromise;
      const pos = locationResult.fix;
      lastFixRef.current = pos;

      if (Platform.OS !== "web") {
        void Haptics.selectionAsync();
      }

      setCheckinLatLng({ lat: pos.lat, lng: pos.lng });
      setCheckinAccuracyM(pos.accuracy ?? null);
      setFixedMapCenter({ lat: pos.lat, lng: pos.lng });

      mapScale.value = withSpring(1, { damping: 12 });
      mapOpacity.value = withTiming(1, { duration: 300 });

      if (locationResult.kind === "review") {
        pulse.value = withTiming(1);
        setState("adjust");
        return;
      }

      await performCheckinSave(pos);
    } catch (err: unknown) {
      controller?.abort();
      pulse.value = withTiming(1);
      setState("error");

      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }

      const { message: msg, retryAfterSec: newRetryAfterSec } = resolveCheckinErrorMessage(
        err,
        "位置情報の取得に失敗しました",
      );
      setErrorMsg(msg);
      setRetryAfterSec(newRetryAfterSec ?? null);
    } finally {
      /* 新測位が並行開始してrefを持ち替えていたら触らない(自分のcontrollerの時だけ掃除) */
      if (activeLocationAbortRef.current === controller) {
        activeLocationAbortRef.current = null;
      }
      checkinInFlightRef.current = false;
    }
  }, [
    performCheckinSave,
    scale,
    pulse,
    mapScale,
    mapOpacity,
    preciseAnchors,
    state,
  ]);

  /** adjust 状態で「この場所に足あとを残す」: 確定済み座標でそのまま保存 */
  const confirmAdjustedCheckin = useCallback(async () => {
    // ★`if (!checkinLatLng)` だけでは足りない（2026-09-01 修正）。
    //   {lat: NaN, lng: NaN} は**オブジェクトなので truthy**＝素通りして保存に進み、
    //   サーバの Zod が弾いて生の英語エラーが画面に出ていた（本番で発生）。
    //   ★サーバ側の assertFiniteLatLng は Zod の手前で落ちるため到達しない。
    //   ここで止めて、利用者には次に何をすればよいかが分かる日本語を見せる。
    const safeLatLng = assertFiniteLatLng(checkinLatLng?.lat, checkinLatLng?.lng);
    if (!safeLatLng) {
      setState("error");
      setErrorMsg("位置を確定できませんでした。地図をもう一度タップするか、測り直してください");
      return;
    }
    if (checkinInFlightRef.current) return;
    checkinInFlightRef.current = true;
    setState("loading");
    setErrorMsg("");
    setRetryAfterSec(null);
    try {
      // ★検証を通した値だけを使う（checkinLatLng を直接読まない）。
      lastFixRef.current = {
        lat: safeLatLng.lat,
        lng: safeLatLng.lng,
        accuracy: checkinAccuracyM ?? 8,
        observedAt: Date.now(),
      };
      await performCheckinSave({
        lat: safeLatLng.lat,
        lng: safeLatLng.lng,
        accuracy: checkinAccuracyM ?? 8,
      });
    } catch (err: unknown) {
      pulse.value = withTiming(1);
      setState("error");
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      const { message: msg, retryAfterSec: newRetryAfterSec } = resolveCheckinErrorMessage(
        err,
        "チェックインに失敗しました",
      );
      setErrorMsg(msg);
      setRetryAfterSec(newRetryAfterSec ?? null);
    } finally {
      checkinInFlightRef.current = false;
    }
  }, [checkinLatLng, checkinAccuracyM, performCheckinSave, pulse]);

  const handleCheckin = useCallback(async () => {
    if (state === "loading") return;

    if (state === "adjust") {
      await confirmAdjustedCheckin();
      return;
    }

    if (!skipLocationIntroRef.current) {
      const introDone = await hasCompletedPostLoginLocationIntro().catch(() => true);
      if (!introDone) {
        setShowLocationIntro(true);
        return;
      }
    }
    skipLocationIntroRef.current = false;

    // ★iOS: 足あとをほかの人の地図に出すかを、初回だけ聞く（断れること。5.1.2(i)）
    if (LIVE_PRESENCE_MANUAL_CHECKIN && footprintConsentRef.current == null) {
      const saved = await readFootprintMapConsent();
      const answer = saved ?? (await askFootprintMapConsent());
      footprintConsentRef.current = answer;
      if (!saved) {
        void saveFootprintMapConsent(answer);
        setTrailVisibilityMutation.mutate({ visibility: answer === "private" ? "private" : "public" });
      }
    }

    await performLocateAndCheckin();
  }, [state, confirmAdjustedCheckin, performLocateAndCheckin, setTrailVisibilityMutation]);

  // ヘッダーのチェックインボタン（components/molecules/header-checkin-button.tsx）から来たら、そのまま測位を始める。
  // `start` は押すたびに変わる値なので、同じ値を2回処理しない。確認待ち(adjust)や測位中は
  // 勝手に保存しない（画面を見せるだけ）。
  // `join=1` はホームの「現在地を登録してシェア」（まだ足あとが無い人向け）から。
  const { start: startParam, join: joinParam } = useLocalSearchParams<{ start?: string; join?: string }>();
  const handledStartRef = useRef<string | null>(null);
  const joinAutoSharedRef = useRef(false);
  useEffect(() => {
    if (!startParam || handledStartRef.current === startParam) return;
    handledStartRef.current = startParam;
    const isJoin = joinParam === "1";
    router.setParams({ start: undefined, join: undefined } as never);
    if (state === "loading" || state === "adjust") return;
    setJoinMode(isJoin);
    joinAutoSharedRef.current = false;
    void handleCheckin();
  }, [startParam, joinParam, state, handleCheckin]);

  // 初めての人は、記録できたらそのまま X の下書きを開く（押した1回で登録→シェアまで）。
  // ★アプリ（iOS/Android）だけ。Web は非同期のあとにタブを開くとポップアップで塞がれるので、
  //   完了画面の「参加をXでシェア」ボタンを押してもらう。
  // ★記録は本人がボタンを押したときだけ（iOS 審査の「手動チェックインのみ」を守る）。
  useEffect(() => {
    if (!joinMode || joinAutoSharedRef.current) return;
    if (state !== "success" && state !== "zero") return;
    if (Platform.OS === "web") return;
    joinAutoSharedRef.current = true;
    void handleShareLocation("x", "join");
  }, [joinMode, state, handleShareLocation]);

  /** 完了画面の「もう一度チェックイン」: 2回目以降はいつもの「〇〇にいるよ」に戻す */
  //  （エラー後の「もう一度」は初回のまま。記録できてからの再チェックインだけ戻す）
  const handleRecheck = useCallback(() => {
    if (state === "success" || state === "zero") setJoinMode(false);
    void handleCheckin();
  }, [state, handleCheckin]);

  /** 保存前プレビューで「もう一度測る」: adjust のまま再測位する（idle を経由しない） */
  const handleRetryLocation = useCallback(() => {
    void performLocateAndCheckin();
  }, [performLocateAndCheckin]);

  /** 説明画面の「次へ」→ そのまま OS の位置情報ダイアログへ進む（Guideline 5.1.1(iv)） */
  const handleLocationIntroNext = useCallback(async () => {
    skipLocationIntroRef.current = true;
    setShowLocationIntro(false);
    await handleCheckin();
  }, [handleCheckin]);

  // ===========================================================================
  // 5. 設定・位置の一時停止
  // ===========================================================================
  const handlePauseToggle = useCallback(() => {
    if (pauseLocation.isPending || resumeLocation.isPending) return;

    if (isPausing) {
      resumeLocation.mutate(undefined, {
        onSuccess: () => {
          setIsPausing(false);
          void settingsQuery.refetch();
          void utils.settings.get.invalidate();
        },
        onError: () => {
          showError("再開に失敗しました。時間をおいて再度お試しください。");
        },
      });
    } else {
      pauseLocation.mutate({ hours: 1 }, {
        onSuccess: () => {
          setIsPausing(true);
          void settingsQuery.refetch();
          void utils.settings.get.invalidate();
        },
        onError: () => {
          showError("一時停止に失敗しました。時間をおいて再度お試しください。");
        },
      });
    }
  }, [isPausing, pauseLocation, resumeLocation, settingsQuery, utils, showError]);

  const isPauseBusy = pauseLocation.isPending || resumeLocation.isPending;
  /** 429のretryAfter待機中。この間はボタンを押させない(サーバーへの追加429を防ぐ) */
  const isRetryCoolingDown = state === "error" && remainingRetrySec > 0;

  const getButtonColor = (): string => {
    switch (state) {
      case "success": return color.success;
      case "error": return color.danger;
      case "zero": return color.accentAlt;
      default: return color.accentIndigo;
    }
  };

  const getButtonIcon = (): string => {
    switch (state) {
      case "loading": return "refresh";
      case "success": return "check";
      case "error": return "close";
      case "zero": return "location-on";
      default: return "location-on";
    }
  };

  const getButtonLabel = (): string => {
    switch (state) {
      case "loading":
        return loadingPhase === "saving"
          ? "足あとを刻んでいます…"
          : isDesktopBrowser
            ? "現在地を探しています…"
            : "君のいる現在地を探しています…";
      case "adjust":
        return "この場所に足あとを残す";
      case "success": return `${newCount}件のすれ違い！`;
      case "error":
        if (isRetryCoolingDown) return `${remainingRetrySec}秒後に再試行できます`;
        return lastFixRef.current ? "もう一度送る" : "もう一度測る";
      case "zero": return "チェックイン完了";
      default: return "現在地を記録する";
    }
  };

  const locatingCopy = isDesktopBrowser
    ? "現在地を探しています…（PCは数秒かかります）"
    : "君のいる現在地を探しています…";
  const locatingAccuracy = formatCheckinAccuracy(checkinAccuracyM);
  const locatingBannerText =
    loadingPhase === "saving"
      ? "足あとを刻んでいます…"
      : locatingAccuracy
        ? `${locatingCopy} ${locatingAccuracy}`
        : locatingCopy;
  const adjustAccuracyHint =
    checkinAccuracyM != null && checkinAccuracyM > 10_000
      ? "この精度では残せません。地図をクリックして位置を指定してください。"
      : checkinAccuracyM != null && checkinAccuracyM > 80
        ? isDesktopBrowser
          ? "PCの測位はズレやすいです。地図をクリックして正しい位置に直せます。"
          : `精度 ${formatCheckinAccuracy(checkinAccuracyM)}。このまま残すか、もう一度測れます。`
        : isDesktopBrowser
          ? "スマホで記録した足あとが近くにあれば自動で寄せています。ズレている場合は地図をクリックして修正してください。"
          : null;

  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  /** スマホは地図を小さくし、シェアCTAが常に見える余白を確保 */
  // ===========================================================================
  // 6. レイアウト計算（画面サイズから地図の高さや余白を決める）
  // ===========================================================================
  const mapHeroHeight = isMobile
    ? Math.min(Math.round(windowWidth * 0.72), 210)
    : Math.min(Math.round(windowHeight * 0.36), 400);
  const stickyDockHeight = CHECKIN_STICKY_DOCK_HEIGHT;
  const mobileWebChrome = Platform.OS === "web" && isMobile ? CHECKIN_MOBILE_WEB_CHROME : 0;
  const bottomScrollInset = computeCheckinScrollBottomInset({
    tabInset,
    stickyDockHeight,
    mobileWebChrome,
  });

  /** チェックイン後（または再チェックイン中・PC位置確認）は地図ファースト。 */
  const isMapFirst =
    state === "success" ||
    state === "zero" ||
    state === "adjust" ||
    (state === "loading" && checkinLatLng != null);
  const isCheckinComplete = state === "success" || state === "zero";

  const mapInteractive = isDesktopBrowser && (state === "adjust" || state === "zero" || state === "success");

  /** 今回のチェックイン座標を DB の古い足あとより優先（東京など過去地点の一瞬表示を防ぐ） */
  const mapPoint: TrailPoint | null =
    checkinLatLng
      ? {
          id: 0,
          lat: checkinLatLng.lat,
          lng: checkinLatLng.lng,
          accuracyM: checkinAccuracyM,
          municipality: null,
          prefecture: null,
          address: checkinAddress ?? checkinLocationName,
          recordedAt: new Date().toISOString(),
        }
      : latestLocation ?? null;

  const placeLine = checkinAddress ?? checkinLocationName;

  const sponsorQuery = trpc.ads.getCards.useQuery(
    {
      slot: "checkin_complete",
      prefecture: checkinPrefecture,
      municipality: checkinMunicipality,
      platform: Platform.OS === "web" ? "web" : Platform.OS === "ios" ? "ios" : "android",
    },
    {
      enabled: isAuthenticated && isCheckinComplete && canRequestSponsor,
      retry: false,
      refetchOnWindowFocus: false,
    },
  );
  const sponsorCard = sponsorQuery.data?.cards[0] ?? null;

  useEffect(() => {
    if (!sponsorCard) return;
    const displayKey = [
      sponsorCard.id,
      checkinLocationId ?? "no-location-id",
      checkinLatLng?.lat.toFixed(6) ?? "no-lat",
      checkinLatLng?.lng.toFixed(6) ?? "no-lng",
    ].join(":");
    if (displayedSponsorKeyRef.current === displayKey) return;
    displayedSponsorKeyRef.current = displayKey;
    setCanRequestSponsor(rememberSponsorCardDisplay());
  }, [sponsorCard, checkinLocationId, checkinLatLng]);

  const handleSponsorPress = useCallback(
    (card: SponsorCardData) => {
      trackSponsor.mutate({ cardId: card.id, event: "click" });
    },
    [trackSponsor],
  );

  const pausedBanner = isPausing ? (
    <View style={styles.pausedBanner}>
      <MaterialIcons name="pause-circle-filled" size={18} color={color.warningText} />
      <Text style={styles.pausedText}>位置情報は一時停止中です</Text>
    </View>
  ) : null;

  const settingsBlock = (
    <>
      <Pressable
        onPress={() => setShowSettings((v) => !v)}
        style={({ pressed }) => [styles.settingsToggle, pressed && { opacity: 0.7 }]}
      >
        <MaterialIcons
          name={isPausing ? "pause-circle-filled" : "tune"}
          size={18}
          color={isPausing ? color.warningText : color.textMuted}
        />
        <Text style={styles.settingsToggleText}>設定・くわしく</Text>
        <MaterialIcons
          name={showSettings ? "expand-less" : "expand-more"}
          size={22}
          color={color.textMuted}
        />
      </Pressable>
      {showSettings && (
        <>
          <View style={styles.pauseSection}>
            <View style={styles.pauseRow}>
              <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
                <Text style={styles.pauseTitle}>位置情報を一時停止</Text>
                <Text style={styles.pauseSubtitle}>停止中はチェックインできません</Text>
              </View>
              <Pressable
                onPress={handlePauseToggle}
                disabled={isPauseBusy}
                style={({ pressed }) => [
                  styles.pauseToggle,
                  { backgroundColor: isPausing ? color.accentPrimary : color.border },
                  pressed && !isPauseBusy && { opacity: 0.7 },
                  isPauseBusy && { opacity: 0.5 },
                ]}
              >
                <View
                  style={[
                    styles.pauseKnob,
                    { transform: [{ translateX: isPausing ? 20 : 0 }] },
                  ]}
                />
              </Pressable>
            </View>
            {isPausing && (
              <Text style={styles.pauseHint}>1時間後に自動再開されます（最大72時間）</Text>
            )}
          </View>
          <View style={styles.infoSection}>
            <View style={styles.infoRow}>
              <MaterialIcons name="security" size={16} color={color.textMuted} style={{ marginRight: 8 }} />
              <Text style={styles.infoText}>
                正確な位置情報を保存し、後から足あとをたどれるようにします
              </Text>
            </View>
            <View style={styles.infoRow}>
              <MaterialIcons name="schedule" size={16} color={color.textMuted} style={{ marginRight: 8 }} />
              <Text style={styles.infoText}>
                すれ違い判定にはH3セルと丸めたグリッドも併用します
              </Text>
            </View>
          </View>
        </>
      )}
    </>
  );

  // 認証済み画面本体（親 checkin.tsx がゲート済み）。見た目(JSX)は
  // checkin-screen-view.tsx に切り出し済み(refactor-instructions.md Debt #11)。

  // ===========================================================================
  // 7. 描画
  // ===========================================================================
  return (
    <CheckinScreenView
      isDesktop={isDesktop}
      isMobile={isMobile}
      isAuthenticated={isAuthenticated}
      user={user}
      state={state}
      isMapFirst={isMapFirst}
      mapPoint={mapPoint}
      fixedMapCenter={fixedMapCenter}
      checkinAccuracyM={checkinAccuracyM}
      checkinLocationId={checkinLocationId}
      placeLine={placeLine}
      streetName={checkinStreetName}
      newCount={newCount}
      errorMsg={errorMsg}
      windowWidth={windowWidth}
      bottomScrollInset={bottomScrollInset}
      locatingBannerText={locatingBannerText}
      mapHeroHeight={mapHeroHeight}
      tabInset={tabInset}
      mobileWebChrome={mobileWebChrome}
      isPausing={isPausing}
      isRetryCoolingDown={isRetryCoolingDown}
      isCheckinComplete={isCheckinComplete}
      mapInteractive={mapInteractive}
      adjustAccuracyHint={adjustAccuracyHint}
      sponsorCard={sponsorCard}
      showLocationIntro={showLocationIntro}
      pausedBanner={pausedBanner}
      settingsBlock={settingsBlock}
      mapStyle={mapStyle}
      pulseStyle={pulseStyle}
      buttonStyle={buttonStyle}
      getButtonColor={getButtonColor}
      getButtonLabel={getButtonLabel}
      getButtonIcon={getButtonIcon}
      handleMapPinAdjust={handleMapPinAdjust}
      handleRetryLocation={handleRetryLocation}
      handleCheckin={handleRecheck}
      handleShareLocation={handleShareLocation}
      isJoinShare={joinMode}
      handleShareFood={() => void handleShareLocation("x", "food")}
      handleShareRoad={handleShareRoad}
      reportedRoadKind={reportedRoadKind}
      sharePreview={sharePreview}
      shareAreaFallback={checkinMunicipality ?? checkinPrefecture ?? null}
      checkinMunicipality={checkinMunicipality}
      handleCopyInstagramLink={handleCopyInstagramLink}
      handleSponsorPress={handleSponsorPress}
      handleLocationIntroNext={handleLocationIntroNext}
      isSharing={isSharing}
    />
  );
}

// =============================================================================
// スタイル
// =============================================================================
const styles = StyleSheet.create({
  authLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  screenFlex: {
    flex: 1,
  },
  mapFirstRoot: {
    flex: 1,
    width: "100%",
    position: "relative",
  },
  mapHeroCompact: {
    width: "100%",
    alignItems: "center",
    marginBottom: 4,
  },
  stickyShareDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    alignItems: "center",
    backgroundColor: color.surface,
    borderTopWidth: 1,
    borderTopColor: color.border,
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 12,
    zIndex: 20,
  },
  encounterBanner: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    marginTop: 8,
    marginBottom: 4,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: color.accentIndigo + "18",
    borderWidth: 1,
    borderColor: color.accentIndigo + "44",
    alignItems: "center",
  },
  encounterBannerSuccess: {
    backgroundColor: color.success + "18",
    borderColor: color.success + "55",
  },
  encounterBannerZero: {
    backgroundColor: color.accentAlt + "18",
    borderColor: color.accentAlt + "55",
  },
  encounterBannerText: {
    color: color.textPrimary,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  mapHero: {
    width: "100%",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  bottomSheetScroll: {
    flex: 1,
  },
  bottomSheetContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    alignItems: "center",
  },
  bottomSheet: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: color.border,
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
  },
  bottomSheetHint: {
    color: color.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
  bottomSheetHintLink: {
    color: color.accentIndigo,
    fontWeight: "700",
    minHeight: 44,
    lineHeight: 44,
  },
  placeLine: {
    color: color.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 24,
  },
  coordLine: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  accuracyHint: {
    color: color.warningText,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 4,
  },
  privacyNote: {
    color: color.textMuted,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
  },
  shareButtonFull: {
    alignSelf: "stretch",
    width: "100%",
  },
  shareButtonSticky: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: "#0F1419",
  },
  recheckButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.accentIndigo,
    backgroundColor: color.surface,
  },
  recheckButtonText: {
    color: color.accentIndigo,
    fontSize: 15,
    fontWeight: "700",
  },
  confirmCheckinButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: color.accentIndigo,
  },
  confirmCheckinButtonText: {
    color: color.textWhite,
    fontSize: 16,
    fontWeight: "800",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: color.textMuted,
    fontSize: 14,
  },
  content: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 40,
    gap: 16,
  },
  description: {
    color: color.textSecondary,
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },
  pausedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: color.warning + "22",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.warning + "44",
  },
  pausedText: {
    color: color.warningText,
    fontSize: 13,
    fontWeight: "600",
  },
  buttonWrap: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    marginVertical: 4,
  },
  pulseRing: {
    position: "absolute",
    left: 8,
    right: 8,
    height: 64,
    borderRadius: 999,
    borderWidth: 2,
  },
  primaryButtonAnimated: {
    width: "100%",
  },
  checkinButton: {
    width: "100%",
    minHeight: 52,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  checkinButtonText: {
    color: color.textWhite,
    fontSize: 16,
    fontWeight: "800",
  },
  checkmarkOverlay: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: {
    color: color.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 4,
  },
  resultBox: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    backgroundColor: color.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  resultTitle: {
    color: color.textPrimary,
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
  },
  resultSubtitle: {
    color: color.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
  },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    alignSelf: "center",
    backgroundColor: palette.black,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 999,
  },
  shareButtonText: {
    color: color.textWhite,
    fontSize: 15,
    fontWeight: "700",
  },
  // Pause toggle
  pauseSection: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    backgroundColor: color.surface,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  pauseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pauseTitle: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  pauseSubtitle: {
    color: color.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  pauseToggle: {
    width: 48,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  pauseKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: color.textWhite,
  },
  pauseHint: {
    color: color.textMuted,
    fontSize: 12,
  },
  // Info section
  infoSection: {
    width: "100%",
    gap: 8,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  infoText: {
    color: color.textMuted,
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },
  // Login gate
  loginGate: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 12,
  },
  loginGateTitle: {
    color: color.textPrimary,
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center",
  },
  loginGateSubtitle: {
    color: color.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
  },
  loginButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.black,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 28,
    marginTop: 8,
  },
  loginButtonText: {
    color: color.textWhite,
    fontSize: 16,
    fontWeight: "700",
  },
  // Map container
  mapContainer: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    position: "relative",
  },
  mapInner: {
    borderRadius: 16,
    width: "100%",
  },
  settingsToggle: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surface,
  },
  settingsToggleText: {
    flex: 1,
    color: color.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
});
