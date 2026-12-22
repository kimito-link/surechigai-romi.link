/**
 * iOS / Android: ストアに新しい版が出ていたら、起動時・前面に戻ったときに更新を促す。
 *
 * 判定は shared/store-update.ts（ストアで入手できる版だけが基準。審査中の版では出ない）。
 * 見た目は OS 標準のダイアログ（Alert）。「何が良くなったか」の一言を添える。
 * 「更新する」:
 *   - iOS: App Store アプリの作品ページを開く
 *   - Android: Google Play のアプリ内更新（expo-in-app-updates）。使えないとき（Play が無い・
 *     Play 側でまだ配信されていない等）は Play の作品ページを開く
 * expo-in-app-updates は Android だけ autolink する（package.json の expo.autolinking.ios.exclude）。
 * iOS で読み込むとネイティブ部品が無くて落ちるので、Android の分岐の中でだけ import する。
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

/** Android: Play のアプリ内更新を始める。始められなければ false */
async function startPlayInAppUpdate(): Promise<boolean> {
  try {
    const InAppUpdates = await import("expo-in-app-updates");
    const info = await InAppUpdates.checkForUpdate();
    if (!info.updateAvailable) return false;
    // 「更新する」を押した人には、その場で入れ替える即時更新（Play の全画面）を優先する
    return await InAppUpdates.startUpdate(info.immediateAllowed !== false);
  } catch {
    return false;
  }
}

async function openStore(platform: StorePlatform): Promise<void> {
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

  const decision = decideStoreUpdate({
    current: Constants.expoConfig?.version ?? null,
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
