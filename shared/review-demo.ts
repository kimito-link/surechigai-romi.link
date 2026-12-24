/**
 * App Review 用のデモアカウント（ID＋パスワードでログイン）— クライアントとサーバーで共有する定数と純関数。
 *
 * 背景（2026-12-10 build 575 却下、Guideline 2.1(a)）:
 *   Apple は「ポスト・みんな・さがす」で中身が見える、ユーザー名とパスワードで入れる
 *   デモアカウントを求めた。X / Apple でのサインインだけでは審査員の画面が空になる。
 *   そこで、ログイン画面に小さく「デモアカウントでログイン」を足し、サーバーで照合して
 *   アプリのセッション（Clerk を通さない）を返す。2026-12-25 に Clerk の ticket からこちらへ替えた
 *   （共有の Clerk で識別子が全部無効なため ticket が通らない。server/review-demo-login.ts）。
 *
 * ★このアカウントは審査専用。X など他サービスのパスワードとは関係ない。
 * ★パスワードそのものはリポに置かない（server/review-demo-login.ts は scrypt のハッシュだけ持つ）。
 */

/** POST { loginId, password } → { session, user } */
export const REVIEW_DEMO_LOGIN_PATH = "/api/auth/review-demo";

/** DB の users.loginMethod。presence.list などで「審査用デモが見ている」を判定する */
export const REVIEW_DEMO_LOGIN_METHOD = "review_demo";

/** 入力の上限（長すぎる入力でハッシュ計算をさせない） */
export const REVIEW_DEMO_MAX_INPUT = 128;

export type ReviewDemoLoginRequest = {
  loginId: string;
  password: string;
};

/** デモのセッションの長さ（審査は数日かかることがある） */
export const REVIEW_DEMO_SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;

export type ReviewDemoSessionUser = { id: number; openId: string; name: string };

export type ReviewDemoLoginResponse =
  | { ok: true; session: string; user: ReviewDemoSessionUser }
  | { ok: false; error: ReviewDemoLoginError };

export type ReviewDemoLoginError =
  | "invalid_request"
  | "invalid_credentials"
  | "too_many_attempts"
  | "disabled"
  | "unavailable";

/** 入力を整える。前後の空白は落とす（コピペで付きやすい）。形が悪ければ null */
export function normalizeReviewDemoInput(
  raw: unknown,
): ReviewDemoLoginRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const { loginId, password } = raw as Record<string, unknown>;
  if (typeof loginId !== "string" || typeof password !== "string") return null;
  const id = loginId.trim();
  const pw = password.trim();
  if (!id || !pw) return null;
  if (id.length > REVIEW_DEMO_MAX_INPUT || pw.length > REVIEW_DEMO_MAX_INPUT) return null;
  return { loginId: id, password: pw };
}

/** 画面に出す文言（審査員は英語で読むので英語を併記する） */
export function reviewDemoErrorMessage(error: ReviewDemoLoginError | "network"): string {
  switch (error) {
    case "invalid_request":
      return "IDとパスワードを入れてください（Enter the user name and password）";
    case "invalid_credentials":
      return "IDかパスワードが違います（Incorrect user name or password）";
    case "too_many_attempts":
      return "しばらく待ってからお試しください（Too many attempts. Please wait a few minutes）";
    case "disabled":
      return "デモアカウントは現在使えません（The demo account is currently disabled）";
    case "network":
      return "通信できませんでした。もう一度お試しください（Network error. Please try again）";
    case "unavailable":
    default:
      return "ログインできませんでした。もう一度お試しください（Sign-in failed. Please try again）";
  }
}
