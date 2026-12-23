/**
 * 「ログインしているか分からない間」に未ログイン向けの表示を出さないための判定（2026-12-23 全アプリ点検）。
 *
 * ★きっかけ: iPhone 版 1.0.3 で、ログイン済みなのに相手のページ（/u/<slug>）に「はじめる」が出た。
 *   - /u/<slug> はログイン判定を Web の localStorage でしかしておらず、アプリでは常に未ログイン扱いだった。
 *   - 各タブは Clerk の読み込みを 1 秒で見切ってゲスト画面に倒していた。Web は cookie のヒントで待てるが、
 *     アプリにはそのヒントが無いので、電波が弱いと起動直後にゲスト画面（はじめる）が出る。
 */

/** Clerk が読み込めないときに見切るまでの時間。Web は従来どおり 1 秒、アプリは 4 秒。 */
export function authReadyTimeoutMs(platformOs: string): number {
  return platformOs === "web" ? 1000 : 4000;
}

export type GuestCtaInput = {
  platformOs: string;
  /** useAuth().isAuthenticated */
  isAuthenticated: boolean;
  /** useAuth().isAuthReady（Clerk が読み込み済み） */
  isAuthReady: boolean;
  /** Web だけ: localStorage / cookie にログインの印があるか（Clerk を読まない公開ページ用） */
  webSessionHint: boolean;
};

/** ログイン済みとみなすか。 */
export function isSignedInForDisplay(input: GuestCtaInput): boolean {
  if (input.isAuthenticated) return true;
  // Web の印は「Clerk の答えが出るまで」の目安。Clerk が読み込み済みで未ログインなら、
  // localStorage に古い __clerk* が残っていても未ログインとして扱う（2026-12-24 別 AI レビューの指摘）。
  return input.platformOs === "web" && input.webSessionHint && !input.isAuthReady;
}

/**
 * 未ログイン向けの案内（「はじめる」等）を出してよいか。
 * アプリでは Clerk の読み込みが終わってから判断する（終わるまでは出さない）。
 */
export function shouldShowGuestCta(input: GuestCtaInput): boolean {
  if (isSignedInForDisplay(input)) return false;
  if (input.platformOs !== "web" && !input.isAuthReady) return false;
  return true;
}
