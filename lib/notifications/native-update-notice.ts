/**
 * iOS / Android: 起動時・前面に戻ったときに、通知の登録とストア更新の案内を行う。
 *
 * ★2026-12-22: 以前は配信中の version.json の commitSha が変わるたびに
 *   「新しい内容が届きました」をローカル通知していた。だがネイティブはバンドル JS を
 *   動かしており、Web の配信が変わっても手元のアプリは変わらない（嘘の通知になる）。
 *   ネイティブの「更新」はストアの新しい版だけなので、ストアの版を基準に案内する
 *   （lib/notifications/native-store-update.ts）。Web は従来どおり web-update-notice。
 *
 * expo-updates はこのアプリの依存に入っていない（入れると Metro が解決に失敗する）。
 */
import { Platform } from "react-native";
import { registerForPushNotifications } from "@/lib/push-notifications";
import { checkNativeStoreUpdate } from "@/lib/notifications/native-store-update";

let inFlight: Promise<void> | null = null;

export function checkNativeUpdateNotice(): Promise<void> {
  if (Platform.OS === "web") return Promise.resolve();
  if (inFlight) return inFlight;
  inFlight = run().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function run(): Promise<void> {
  await registerForPushNotifications().catch(() => null);
  await checkNativeStoreUpdate();
}
