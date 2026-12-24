/**
 * 「ログインしているか分からない間」に未ログイン向けの表示を出さないための判定（2026-12-23 全アプリ点検）。
 * ログインの確認待ちの判断は、画面ごとに書かずにここ1か所に集める。
 *
 * ★きっかけ: iPhone 版 1.0.3 で、ログイン済みなのに相手のページ（/u/<slug>）に「はじめる」が出た。
 *   - /u/<slug> はログイン判定を Web の localStorage でしかしておらず、アプリでは常に未ログイン扱いだった。
 *   - 各タブは Clerk の読み込みを 1 秒で見切ってゲスト画面に倒していた。Web は cookie のヒントで待てるが、
 *     アプリにはそのヒントが無かった（#268 で端末に印を残すようにした。lib/auth/native-session-hint.ts）。
 *   - 印は「Clerk の読み込みが一度終わったあと」にしか残らない。印を持たない版から上げた直後の初回起動や、
 *     印が消えた端末でも「はじめる」を出さないよう、アプリは印が無くても少し長めに待つ。
 */

/** ログイン済みの印が無い Web で、ゲスト画面を出すまで待つ時間（従来どおり）。 */
export const GUEST_WAIT_MS_WEB = 1000;
/** ログイン済みの印が無いアプリで待つ時間。印を持たない版から上げた直後の初回起動もここに当たる。 */
export const GUEST_WAIT_MS_NATIVE = 4000;
/** ログイン済みの印がある人に、Clerk の確認を待つ上限（これを過ぎたら通信不調とみてゲスト扱い）。 */
export const SIGNED_IN_HINT_WAIT_MS = 8000;

/** Clerk が読み込めないときに見切るまでの時間。 */
export function authReadyTimeoutMs(input: { platformOs: string; hasSessionHint: boolean }): number {
  if (input.hasSessionHint) return SIGNED_IN_HINT_WAIT_MS;
  return input.platformOs === "web" ? GUEST_WAIT_MS_WEB : GUEST_WAIT_MS_NATIVE;
}

/**
 * ホームなどで、Clerk の確認が終わる前にゲスト画面を出さず待機画面で待つか。
 * Web は印があるときだけ待つ（印が無ければ静的 HTML のゲスト画面をすぐ出す）。アプリは常に待つ。
 */
export function shouldWaitForAuthBeforeGuest(input: { platformOs: string; hasSessionHint: boolean }): boolean {
  return input.platformOs !== "web" || input.hasSessionHint;
}

export type GuestCtaInput = {
  platformOs: string;
  /** useAuth().isAuthenticated */
  isAuthenticated: boolean;
  /** useAuth().isAuthReadyForUI（Clerk の読み込みが終わった、または見切った） */
  isAuthReady: boolean;
  /**
   * Web の公開ページ（/u/*。Clerk を読まない軽いシェル）だけが渡す、localStorage / cookie のログインの印。
   * 省略（undefined）した画面は useAuth() だけで決める。アプリでは見ない。
   */
  webSessionHint?: boolean;
};

/** ログイン済みとみなすか。 */
export function isSignedInForDisplay(input: GuestCtaInput): boolean {
  if (input.isAuthenticated) return true;
  return input.platformOs === "web" && input.webSessionHint === true;
}

/**
 * 未ログイン向けの案内（「はじめる」「ログイン」等）を出してよいか。
 * - Web の公開ページ（webSessionHint を渡す画面）: 印が無ければ Clerk を待たずに出す
 *   （静的に書き出した HTML にログインの誘いを含めたままにする。後から出すと画面がずれ、集客が落ちる）。
 * - それ以外（アプリ・Clerk を読む Web の画面）: 確認が終わるまでは出さない。
 */
export function shouldShowGuestCta(input: GuestCtaInput): boolean {
  if (isSignedInForDisplay(input)) return false;
  if (input.platformOs === "web" && input.webSessionHint !== undefined) return true;
  return input.isAuthReady;
}
