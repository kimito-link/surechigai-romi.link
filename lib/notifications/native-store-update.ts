/**
 * iOS / Android: ストアに新しい版が出ていたら、起動時・前面に戻ったときに更新を促す。
 *
 * 判定は shared/store-update.ts（ストアで入手できる版だけが基準。審査中の版では出ない）。
 * 見た目は OS 標準のダイアログ（Alert）。「何が良くなったか」の一言を添える。
 * 「更新する」:
 *   - iOS: App Store アプリの作品ページを開く
 *   - Android: Google Play のアプリ内更新（modules/play-in-app-update、即時更新）。使えないとき
 *     （Play が無い・Play 側でまだ配信されていない等）は Play の作品ページを開く
 * ★外部ライブラリ expo-in-app-updates は Kotlin の新しい書き方で Expo 54 のビルドが通らなかった
 *   （2026-12-22 android-r8-probe）。必要なのは即時更新を始めるだけなので、Android 専用の小さな
 *   ローカルモジュールにした。iOS にはネイティブ部品を足さない（requireOptionalNativeModule で null）。
 * 「あとで」は同じ版について3日間出さない。MINIMUM_SUPPORTED_VERSION より古い版は「あとで」を出さない。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import { Alert, Linking, Platform } from "react-native";
import appConfig from "@/app.config.json";
import { androidStoreUrl, iosStoreUrl } from "@/lib/store-links";
import {
  MINIMUM_SUPPORTED_VERSION,
  STORE_LATEST_URL,
  STORE_UPDATE_DISMISSED_KEY,
  decideStoreUpdate,
  readDismissed,
  readStoreLatest,
  storeAppUrl,
  storeUpdateCopy,
  pendingStoreUpdate,
  compareVersions,
  type PendingStoreUpdate,
  type StorePlatform,
} from "@/shared/store-update";

/** 前面に戻るたびに API を叩かない */
const RECHECK_INTERVAL_MS = 30 * 60 * 1000;
/** 起動直後は位置情報の許可などと重なるので少し待つ */
const START_DELAY_MS = 4_000;

const startedAt = Date.now();

/* ヘッダーの「やること」用。更新するまで残す（「あとで」では消さない） */
let pending: PendingStoreUpdate | null = null;
const listeners = new Set<() => void>();

export function getPendingStoreUpdate(): PendingStoreUpdate | null {
  return pending;
}

export function subscribePendingStoreUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setPending(next: PendingStoreUpdate | null): void {
  if (JSON.stringify(pending) === JSON.stringify(next)) return;
  pending = next;
  listeners.forEach((listener) => listener());
}
let lastCheckedAt = 0;
let showing = false;

function currentPlatform(): StorePlatform | null {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  return null;
}

type Latest = { version: string | null; note: string | null };

async function fetchLatest(platform: StorePlatform): Promise<Latest> {
  try {
    const res = await fetch(STORE_LATEST_URL, { cache: "no-store" });
    if (!res.ok) return { version: null, note: null };
    const latest = readStoreLatest(await res.json());
    return latest
      ? { version: latest[platform], note: latest.notes[platform] }
      : { version: null, note: null };
  } catch {
    return { version: null, note: null };
  }
}

/** modules/play-in-app-update（Android だけのネイティブ部品）。iOS・Web では null */
type PlayInAppUpdate = { startImmediateUpdate(): Promise<boolean> };

/** Android: Play のアプリ内更新（即時更新）を始める。始められなければ false */
async function startPlayInAppUpdate(): Promise<boolean> {
  try {
    const native = requireOptionalNativeModule<PlayInAppUpdate>("PlayInAppUpdate");
    if (!native) return false;
    return (await native.startImmediateUpdate()) === true;
  } catch {
    return false;
  }
}

export async function openStore(platform: StorePlatform): Promise<void> {
  if (platform === "android" && (await startPlayInAppUpdate())) return;
  const app = storeAppUrl(platform, {
    ascAppId: appConfig.stores.ascAppId,
    playPackageName: appConfig.stores.playPackageName,
  });
  const web =
    (platform === "ios" ? iosStoreUrl() : androidStoreUrl()) ??
    (platform === "ios"
      ? `https://apps.apple.com/jp/app/id${appConfig.stores.ascAppId}`
      : `https://play.google.com/store/apps/details?id=${appConfig.stores.playPackageName}`);
  try {
    await Linking.openURL(app);
  } catch {
    await Linking.openURL(web).catch(() => undefined);
  }
}

export async function checkNativeStoreUpdate(): Promise<void> {
  const platform = currentPlatform();
  if (!platform || showing) return;
  const now = Date.now();
  if (now - lastCheckedAt < RECHECK_INTERVAL_MS) return;
  lastCheckedAt = now;

  if (now - startedAt < START_DELAY_MS) {
    await new Promise((resolve) => setTimeout(resolve, START_DELAY_MS - (now - startedAt)));
  }

  const [{ version: latest, note }, dismissedRaw] = await Promise.all([
    fetchLatest(platform),
    AsyncStorage.getItem(STORE_UPDATE_DISMISSED_KEY).catch(() => null),
  ]);

  const current = Constants.expoConfig?.version ?? null;
  // 取れなかったときは前の状態を残す（通信の失敗で印が消えたり出たりしないように）。
  // 次に前面へ戻ったときに取り直せるよう、30分の間引きも解く。
  if (!latest) lastCheckedAt = 0;
  if (latest) {
    const next = pendingStoreUpdate({
      platform,
      current,
      latest,
      note,
      minimum: MINIMUM_SUPPORTED_VERSION[platform],
    });
    // 一度知った新しい版より古い値が返ってきたら（CDN の古い写し）、印は下げずに次の前面復帰で取り直す。
    // 端末側が更新して current が追いついたときは、ふつうに消す。
    const staleAnswer =
      pending != null &&
      compareVersions(latest, pending.latest) < 0 &&
      (current == null || compareVersions(current, pending.latest) < 0);
    if (staleAnswer) {
      // 古い写しでは案内（ダイアログ）も出さない
      lastCheckedAt = 0;
      return;
    }
    setPending(next);
  }

  const decision = decideStoreUpdate({
    current,
    latest,
    minimum: MINIMUM_SUPPORTED_VERSION[platform],
    dismissed: readDismissed(dismissedRaw),
    now: Date.now(),
  });
  if (!decision.show || showing) return;

  const copy = storeUpdateCopy(platform, decision.latest, decision.force, note);
  showing = true;
  const done = () => {
    showing = false;
  };

  const update = {
    text: copy.update,
    onPress: () => {
      done();
      void openStore(platform);
      // 強制のときは、戻ってきたらもう一度出す
      if (decision.force) lastCheckedAt = 0;
    },
  };
  const later = {
    text: copy.later,
    style: "cancel" as const,
    onPress: () => {
      done();
      void AsyncStorage.setItem(
        STORE_UPDATE_DISMISSED_KEY,
        JSON.stringify({ version: decision.latest, at: Date.now() }),
      ).catch(() => undefined);
    },
  };

  Alert.alert(copy.title, copy.body, decision.force ? [update] : [later, update], {
    cancelable: !decision.force,
    onDismiss: later.onPress,
  });
}
