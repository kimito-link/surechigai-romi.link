/**
 * 居場所の自動送信（Android）が位置情報の許可を求めるのは、アプリを起動してから1回だけにする。
 *
 * ★2026-12-29 moto g64y（Play の 1.0.6）: 居場所 ON で位置情報をまだ許可していない人に、
 *   「位置情報へのアクセスを許可しますか？」が閉じても「許可しない」を押しても出続けた。
 *   Android の許可の確認は別の画面なので、出ている間アプリは裏に回る（AppState が active でなくなる）。
 *   戻ってきたとき（active）に use-live-presence の startWatching がまた許可を求め、繰り返していた。
 *   ここでは、すでに許可されていればそのまま使い、まだなら起動中に1回だけ聞く。
 *   断られた・もう聞けない（canAskAgain=false）ときは聞かずに止める。
 *   もう一度聞くのは、居場所を ON にし直す・チェックインを押すなど本人が操作したとき（別の道）。
 */

type PermissionResponse = { status: string; canAskAgain?: boolean };
export type LocationPermissionApi = {
  getForegroundPermissionsAsync: () => Promise<PermissionResponse>;
  requestForegroundPermissionsAsync: () => Promise<PermissionResponse>;
};

let askedThisLaunch = false;
let inFlight: Promise<boolean> | null = null;

export function ensureAutoLocationPermission(Location: LocationPermissionApi): Promise<boolean> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status === "granted") return true;
    if (askedThisLaunch || current.canAskAgain === false) return false;
    askedThisLaunch = true;
    const requested = await Location.requestForegroundPermissionsAsync();
    return requested.status === "granted";
  })()
    .catch(() => false)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function resetAutoLocationPermissionForTest(): void {
  askedThisLaunch = false;
  inFlight = null;
}
