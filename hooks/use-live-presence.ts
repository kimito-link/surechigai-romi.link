/**
 * 居場所のリアルタイム公開（レーダー）。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform, type AppStateStatus } from "react-native";
import { trpc } from "@/lib/trpc";
import {
  LIVE_PRESENCE_MIN_PULSE_GAP_MS,
  LIVE_PRESENCE_PULSE_INTERVAL_MS,
} from "@/modules/encounter/core/live-presence";
import type { CurrentLocation } from "@/lib/get-current-location";
import { startWebLiveLocationSession, type LiveLocationSession } from "@/lib/live-location-session";
import { readLocationOptInSync } from "@/lib/location-opt-in";
import {
  LIVE_PRESENCE_MANUAL_CHECKIN,
  LIVE_PRESENCE_MANUAL_VISIBLE_MINUTES,
} from "@/lib/live-presence-manual";
import { publishUnopenedSummary } from "@/lib/encounter-notice";
import { ensureAutoLocationPermission } from "@/lib/live-presence-auto-permission";
import {
  readLivePresenceUserOffSync,
  readOptimisticLivePresenceDesired,
  saveLivePresenceUserOff,
  setOptimisticLivePresenceDesired,
  subscribeOptimisticLivePresenceDesired,
} from "@/lib/live-presence-user-prefs";

type PulseInput = {
  lat: number;
  lng: number;
  accuracy?: number;
};

async function readNativeLocation(): Promise<CurrentLocation> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Location = (await import("expo-location")) as any;
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy?.Balanced ?? 4,
  });
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
  };
}

/** マイページ等: ON/OFF トグル用 */
export function useLivePresenceControls() {
  const utils = trpc.useUtils();
  const settingsQuery = trpc.settings.get.useQuery();
  const setEnabledMutation = trpc.presence.setEnabled.useMutation({
    onSuccess: () => utils.settings.invalidate(),
  });
  const pulseMutation = trpc.presence.pulse.useMutation({
    onSuccess: () => utils.presence.list.invalidate(),
  });

  const [liveEnabled, setLiveEnabled] = useState(false);
  /** 手動チェックイン（iOS）で最後に地図に出した時刻 */
  const [lastCheckInAt, setLastCheckInAt] = useState<number | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  /**
   * いまの場所を1回だけ地図に出す（手動チェックイン）。
   * iOS では自動送信しないので、地図に出るのはこれを押したときだけ。
   */
  const pulseMutateAsync = pulseMutation.mutateAsync;
  const checkInNow = useCallback(async () => {
    setCheckInError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const Location = (await import("expo-location")) as any;
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setCheckInError("位置情報が許可されていないため、地図に出せませんでした");
        return false;
      }
      const loc = await readNativeLocation();
      const result = await pulseMutateAsync({ lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy });
      if (result?.ok === false) {
        setCheckInError("地図に出せませんでした。少し時間をおいてもう一度お試しください");
        return false;
      }
      setLastCheckInAt(Date.now());
      return true;
    } catch {
      setCheckInError("地図に出せませんでした。少し時間をおいてもう一度お試しください");
      return false;
    }
  }, [pulseMutateAsync]);

  useEffect(() => {
    if (settingsQuery.data) {
      setLiveEnabled(settingsQuery.data.livePresenceEnabled ?? false);
    }
  }, [settingsQuery.data]);

  const applyToggle = useCallback(
    (next: boolean, afterEnabled?: () => void) => {
      const prev = liveEnabled;
      setLiveEnabled(next);
      if (next) {
        void saveLivePresenceUserOff(false);
        setOptimisticLivePresenceDesired(true);
      } else {
        void saveLivePresenceUserOff(true);
        setOptimisticLivePresenceDesired(false);
      }
      setEnabledMutation.mutate(
        { enabled: next },
        {
          onSuccess: () => {
            if (next) afterEnabled?.();
          },
          onError: () => {
            setLiveEnabled(prev);
            setOptimisticLivePresenceDesired(prev);
          },
        },
      );
    },
    [liveEnabled, setEnabledMutation],
  );

  const toggleLivePresence = useCallback(
    (next: boolean) => {
      if (!LIVE_PRESENCE_MANUAL_CHECKIN || !next) {
        applyToggle(next);
        return;
      }
      // ★iOS: ON にする前に毎回許可を求める（断れること）。2026-11-21 build 556 却下 5.1.2(i)。
      Alert.alert(
        "あなたの位置を地図に出しますか？",
        "ONにすると、「いまの場所を地図に出す」を押したときだけ、あなたのアイコンと現在地（正確な位置）が" +
          `ほかのユーザーの地図に約${LIVE_PRESENCE_MANUAL_VISIBLE_MINUTES}分間表示されます。` +
          "自動では表示されません。いつでもOFFにできます。",
        [
          { text: "許可しない", style: "cancel" },
          {
            text: "許可して、いま地図に出す",
            onPress: () => applyToggle(true, () => void checkInNow()),
          },
        ],
      );
    },
    [applyToggle, checkInNow],
  );

  const isPausing =
    settingsQuery.data?.locationPausedUntil != null &&
    new Date(settingsQuery.data.locationPausedUntil).getTime() > Date.now();

  return {
    liveEnabled,
    toggleLivePresence,
    isPausing,
    isLoading: settingsQuery.isLoading || setEnabledMutation.isPending,
    /** true のとき（iOS）、地図に出るのは checkInNow を押したときだけ */
    manualCheckIn: LIVE_PRESENCE_MANUAL_CHECKIN,
    checkInNow,
    isCheckingIn: pulseMutation.isPending,
    lastCheckInAt,
    checkInError,
  };
}

/**
 * 実効的な居場所公開のON判定。
 * 仕様(意図的・2026-07-11確認): サーバー設定が未ON(false)でも、位置opt-in済みで
 * ユーザーが明示OFFにしていなければ true = 既定で灯を点す(「在席の地図」を賑わせる製品判断)。
 * OFFの正はユーザーの明示操作(readLivePresenceUserOffSync)のみ。
 * 監査P1-5でバッテリー負荷の指摘があったが、常駐は watch + MIN_PULSE_GAP のスロットルで
 * 抑制済みのため仕様として維持。変えるときはこの製品判断ごと見直すこと。
 */
function useEffectiveLivePresenceEnabled(serverEnabled: boolean): boolean {
  const [optimistic, setOptimistic] = useState(readOptimisticLivePresenceDesired);

  useEffect(() => subscribeOptimisticLivePresenceDesired(() => {
    setOptimistic(readOptimisticLivePresenceDesired());
  }), []);

  // ★iOS は自動で位置を送り続けない（手動チェックインのみ）。lib/live-presence-manual.ts 参照
  if (LIVE_PRESENCE_MANUAL_CHECKIN) return false;
  if (readLivePresenceUserOffSync()) return false;
  if (serverEnabled) return true;
  if (optimistic) return true;
  if (readLocationOptInSync() && !readLivePresenceUserOffSync()) return true;
  return false;
}

/** タブ内バックグラウンド: ON 中に watch + pulse */
export function useLivePresenceSync(options?: { enabled?: boolean }) {
  const shouldRun = options?.enabled ?? true;
  const utils = trpc.useUtils();
  const settingsQuery = trpc.settings.get.useQuery(undefined, {
    enabled: shouldRun,
  });
  const pulseMutation = trpc.presence.pulse.useMutation();

  const serverEnabled = settingsQuery.data?.livePresenceEnabled ?? false;
  const liveEnabled = useEffectiveLivePresenceEnabled(serverEnabled);
  const liveEnabledRef = useRef(false);
  const webSessionRef = useRef<LiveLocationSession | null>(null);
  const nativeWatchRef = useRef<{ remove: () => void } | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPulseAtRef = useRef(0);
  const allowImmediatePulseRef = useRef(true);

  useEffect(() => {
    liveEnabledRef.current = liveEnabled;
  }, [liveEnabled]);

  // 依存は安定参照のみにする（2026-07-04 障害対応）:
  // `pulseMutation` オブジェクトはレンダー毎に新しい参照になるため、これを依存に入れると
  // 「pulse送信 → mutation状態変化で再レンダー → sendPulse/startWatching 再生成 →
  // effect 再実行で watch 再起動＝即時pulse許可リセット → 即pulse送信 → …」の
  // 無限ループになる（実測: presence.pulse が数秒で1000リクエスト・全429）。
  // mutateAsync は React Query が安定参照を保証している。
  const pulseMutateAsync = pulseMutation.mutateAsync;
  const sendPulse = useCallback(
    async (loc: PulseInput) => {
      if (!liveEnabledRef.current) return;
      const now = Date.now();
      const immediate = allowImmediatePulseRef.current;
      if (!immediate && now - lastPulseAtRef.current < LIVE_PRESENCE_MIN_PULSE_GAP_MS) {
        return;
      }
      allowImmediatePulseRef.current = false;
      lastPulseAtRef.current = now;
      try {
        const result = await pulseMutateAsync({
          lat: loc.lat,
          lng: loc.lng,
          accuracy: loc.accuracy,
        });
        // 未開封のすれちがいが載っていたら表示側へ渡すだけ（新しい取得はしない）。
        // ここで await や state 更新をしない＝この hook の依存配列を増やさない
        // （pulseMutation オブジェクトを依存に入れて 429 の嵐を起こした前科がある）
        if (result?.unopened) {
          publishUnopenedSummary(result.unopened);
        }
        utils.presence.list.invalidate();
      } catch {
        // 次回 pulse に任せる（lastPulseAtRef は送信前に更新済みなので
        // 失敗時も MIN_PULSE_GAP のクールダウンが効く）
      }
    },
    [pulseMutateAsync, utils],
  );

  const stopWatching = useCallback(() => {
    if (pulseTimerRef.current) {
      clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    webSessionRef.current?.stop();
    webSessionRef.current = null;
    nativeWatchRef.current?.remove();
    nativeWatchRef.current = null;
  }, []);

  const startWatching = useCallback(async () => {
    stopWatching();
    if (!liveEnabledRef.current) return;

    allowImmediatePulseRef.current = true;
    lastPulseAtRef.current = 0;

    const onLocation = (loc: CurrentLocation) => {
      void sendPulse(loc);
    };

    if (Platform.OS === "web") {
      webSessionRef.current = startWebLiveLocationSession(onLocation);
      pulseTimerRef.current = setInterval(() => {
        if (!liveEnabledRef.current) return;
        webSessionRef.current?.refreshNow();
      }, LIVE_PRESENCE_PULSE_INTERVAL_MS);
      return;
    }

    // ★許可は起動中に1回だけ聞く。許可の確認でアプリが裏に回り、戻るたびにここへ来て
    //   聞き直していた（断っても出続けた。2026-12-29 moto g64y）。lib/live-presence-auto-permission.ts
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Location = (await import("expo-location")) as any;
    if (!(await ensureAutoLocationPermission(Location))) return;
    if (!liveEnabledRef.current) return;

    try {
      const initial = await readNativeLocation();
      await sendPulse(initial);
    } catch {
      // watch に任せる
    }

    pulseTimerRef.current = setInterval(() => {
      if (!liveEnabledRef.current) return;
      readNativeLocation()
        .then((loc) => sendPulse(loc))
        .catch(() => {});
    }, LIVE_PRESENCE_PULSE_INTERVAL_MS);

    nativeWatchRef.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy?.Balanced ?? 4,
        timeInterval: LIVE_PRESENCE_PULSE_INTERVAL_MS,
        distanceInterval: 30,
      },
      (pos: { coords: { latitude: number; longitude: number; accuracy: number } }) => {
        void sendPulse({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
    );
  }, [sendPulse, stopWatching]);

  useEffect(() => {
    if (!shouldRun || !liveEnabled) {
      stopWatching();
      return;
    }
    void startWatching();
    return stopWatching;
  }, [shouldRun, liveEnabled, startWatching, stopWatching]);

  useEffect(() => {
    if (!shouldRun) return;
    const onAppState = (state: AppStateStatus) => {
      if (state === "active" && liveEnabledRef.current) {
        void startWatching();
      } else if (state !== "active") {
        stopWatching();
      }
    };
    const sub = AppState.addEventListener("change", onAppState);
    return () => sub.remove();
  }, [shouldRun, startWatching, stopWatching]);
}
