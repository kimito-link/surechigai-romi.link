/**
 * 「いま見ている人がログインしているか」を、未ログイン向け表示を出してよいかの3状態で返す。
 *
 * ★2026-12-23: iPhone 版 1.0.3 で、ログイン済みの人が相手のページ（/u/<slug>）を開くと
 *   「ログイン」ボタンと「あなたの足あとも、地図に刻めます」の案内が出ていた。
 *   /u/* は Web の軽量版の判定（localStorage に Clerk のキーがあるか）しか見ておらず、
 *   ネイティブには localStorage が無いので常に「未ログイン」になっていた。
 *   あわせて、ログイン状態の確認中（Clerk の読み込み待ち）に未ログイン向けの表示が
 *   一瞬出ないよう、確認が終わるまでは "checking" を返す。
 *
 * - "checking" … どちらの表示も出さない（ログイン案内も、ログイン中だけの表示も）
 * - "member"   … ログイン中
 * - "guest"    … 未ログインが確定。ログインの案内を出してよい
 */
export type ViewerAuthGate = "checking" | "member" | "guest";

export type ViewerAuthGateInput = {
  /** Platform.OS */
  platform: string;
  /** useAuth().isAuthReady（Clerk の読み込みが終わったか） */
  isAuthReady: boolean;
  /** useAuth().isAuthenticated */
  isAuthenticated: boolean;
  /**
   * Web の軽量判定（hasClerkSessionInStorage）の結果。
   * まだ確かめていない間は null（Web の初回描画は localStorage を読む前）。
   * 省略（undefined）した画面は useAuth() だけで決める。ネイティブでは使わない。
   */
  webStorageSession?: boolean | null;
};

export function resolveViewerAuthGate({
  platform,
  isAuthReady,
  isAuthenticated,
  webStorageSession,
}: ViewerAuthGateInput): ViewerAuthGate {
  if (isAuthReady && isAuthenticated) return "member";

  if (platform === "web" && webStorageSession !== undefined) {
    // Web の公開ページは Clerk を読まない軽量版（GuestAuthProvider）で開くことがある。
    // その場合 useAuth() は常に未ログインを返すので、localStorage の判定を優先する。
    if (webStorageSession === true) return "member";
    if (webStorageSession === null) return "checking";
    return "guest";
  }

  // iOS / Android（と localStorage を見ない Web の画面）は Clerk の読み込みが終わるまで確定させない。
  if (!isAuthReady) return "checking";
  return isAuthenticated ? "member" : "guest";
}
