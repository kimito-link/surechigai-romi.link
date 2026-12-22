/**
 * iOS / Android: ストアに新しい版が出ていたら、起動時・前面に戻ったときに更新を促す。
 *
 * 判定は shared/store-update.ts（ストアで入手できる版だけが基準。審査中の版では出ない）。
 * 見た目は OS 標準のダイアログ（Alert）。「更新する」でストアアプリの作品ページを開く。
 * 「あとで」は同じ版について3日間出さない。MINIMUM_SUPPORTED_VERSION より古い版は「あとで」を出さない。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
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
  type StorePlatform,
} from "@/shared/store-update";

/** 前面に戻るたびに API を叩かない */
const RECHECK_INTERVAL_MS = 30 * 60 * 1000;
/** 起動直後は位置情報の許可などと重なるので少し待つ */
const START_DELAY_MS = 4_000;

const startedAt = Date.now();
let lastCheckedAt = 0;
let showing = false;

function currentPlatform(): StorePlatform | null {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  return null;
}

async function fetchLatest(platform: StorePlatform): Promise<string | null> {
  try {
    const res = await fetch(STORE_LATEST_URL, { cache: "no-store" });
    if (!res.ok) return null;
    const latest = readStoreLatest(await res.json());
    return latest ? latest[platform] : null;
  } catch {
    return null;
  }
}

async function openStore(platform: StorePlatform): Promise<void> {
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

  const [latest, dismissedRaw] = await Promise.all([
    fetchLatest(platform),
    AsyncStorage.getItem(STORE_UPDATE_DISMISSED_KEY).catch(() => null),
  ]);

  const decision = decideStoreUpdate({
    current: Constants.expoConfig?.version ?? null,
    latest,
    minimum: MINIMUM_SUPPORTED_VERSION[platform],
    dismissed: readDismissed(dismissedRaw),
    now: Date.now(),
  });
  if (!decision.show || showing) return;

  const copy = storeUpdateCopy(platform, decision.latest, decision.force);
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
