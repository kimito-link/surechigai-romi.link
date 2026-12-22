/**
 * アプリ（iOS・Android）が古い版のとき、ストアでの更新を案内する（判定と取得。画面は
 * components/providers/store-update-prompt.tsx）。
 *
 * なぜ要る（2026-12-22 りんくの全アプリ共通ルール）:
 *   このアプリは JS もバイナリに入っている（expo-updates なし）。直した内容はストアで更新した人にしか届かない。
 *
 * 決まり（りんくのルールの要点。kimitolink-linktree の lib/native/app-update.ts と同じ判定）:
 *   - 案内はストアで実際に入手できる版があるときだけ（審査中の版では出さない）。
 *     iOS は iTunes lookup（公開後の版だけ返る）。Android は Play の公開版を外から確かめられないので、
 *     公開を確かめてから public/app-update.json の androidLiveVersion にその版を入れたときだけ。
 *   - 「何が良くなったか」は app-update.json の releases から一言（無い版は一言なし）。
 *   - 「あとで」で閉じた版は2度出さない（AsyncStorage）。
 *   - 更新必須（あとで無し）は minimumVersion を入れたときだけ。
 *   - 確かめに失敗・8秒で返らないときは何も出さない（アプリはふつうに使える）。
 */
import Constants from "expo-constants";
import { Linking, Platform } from "react-native";
import appConfigJson from "@/app.config.json";

export const STORE_UPDATE_DISMISS_KEY = "kimito:app-update-dismissed";
export const STORE_UPDATE_TIMEOUT_MS = 8000;
/** 設定は本番の Web から取る（Web を出せばアプリを出し直さずに一言・必須の線を直せる）。 */
export const STORE_UPDATE_CONFIG_URL = `https://${appConfigJson.identity.productionDomain}/app-update.json`;

export type StorePlatform = "ios" | "android";

export type StoreUpdateConfig = {
  releases?: { version: string; note: string }[];
  minimumVersion?: { ios?: string | null; android?: string | null };
  androidLiveVersion?: string | null;
};

export type StoreUpdatePrompt = {
  kind: "optional" | "required";
  dismissKey: string;
  note: string | null;
};

/** "1.0.10" と "1.0.9" を数字で比べる。a が新しければ正。 */
export function compareVersions(a: string, b: string): number {
  const pa = String(a).split(".");
  const pb = String(b).split(".");
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (Number.parseInt(pa[i] ?? "", 10) || 0) - (Number.parseInt(pb[i] ?? "", 10) || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** いま入っている版とストアの公開版から、案内の中身を決める。出さないときは null。 */
export function decideStoreUpdate(
  platform: StorePlatform,
  currentVersion: string | null,
  storeVersion: string | null,
  config: StoreUpdateConfig,
  dismissed: string | null,
): StoreUpdatePrompt | null {
  if (!currentVersion || !storeVersion) return null;
  if (compareVersions(storeVersion, currentVersion) <= 0) return null;
  const dismissKey = `${platform}:${storeVersion}`;
  const minimum = config.minimumVersion?.[platform] ?? null;
  const required = Boolean(minimum) && compareVersions(currentVersion, minimum as string) < 0;
  if (!required && dismissed === dismissKey) return null;
  const note = config.releases?.find((r) => r.version === storeVersion)?.note.trim() || null;
  return { kind: required ? "required" : "optional", dismissKey, note };
}

export function withTimeout<T>(promise: Promise<T>, ms = STORE_UPDATE_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** このバイナリの版（expo-updates が無いので app.config の version＝入っている版）。 */
export function installedVersion(): string | null {
  const v = Constants.expoConfig?.version;
  return typeof v === "string" && v ? v : null;
}

/** App Store で公開中の版（iTunes lookup は公開後の版だけ返す）。 */
export async function fetchAppStoreVersion(): Promise<string | null> {
  const bundleId = appConfigJson.identity.bundleId;
  const res = await withTimeout(fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=jp`));
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: { version?: unknown }[] };
  const v = data.results?.[0]?.version;
  return typeof v === "string" && /^\d+(\.\d+)*$/.test(v) ? v : null;
}

export async function fetchStoreUpdateConfig(): Promise<StoreUpdateConfig> {
  try {
    const res = await withTimeout(fetch(STORE_UPDATE_CONFIG_URL, { cache: "no-store" }));
    return res.ok ? ((await res.json()) as StoreUpdateConfig) : {};
  } catch {
    return {};
  }
}

/** ストアのアプリのページを開く。iOS は App Store アプリ、Android は Play アプリ（無ければ Web の Play）。 */
export async function openStorePage(platform: StorePlatform): Promise<void> {
  if (platform === "ios") {
    await Linking.openURL(`itms-apps://apps.apple.com/app/id${appConfigJson.stores.ascAppId}`);
    return;
  }
  const pkg = appConfigJson.stores.playPackageName;
  try {
    await Linking.openURL(`market://details?id=${pkg}`);
  } catch {
    await Linking.openURL(`https://play.google.com/store/apps/details?id=${pkg}`);
  }
}

export function currentPlatform(): StorePlatform | null {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;
}
