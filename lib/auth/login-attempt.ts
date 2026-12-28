/**
 * アプリのログイン（X / Apple / kimito.link のシート）の「いま押している方法」と「閉じた・失敗した案内」を
 * 画面の外に1つだけ持つ。
 *
 * ★なぜ画面の state ではないか（2026-12-28 #329）:
 *   app/sign-in.tsx は Clerk の準備ができるまで準備中の画面（ClerkMountFallback）を出し、
 *   準備ができたら本物の画面（ClerkSignIn）に差し替える。準備中の画面のボタンは login() の結果を
 *   見ておらず、シートを閉じても何も出なかった（行き止まり）。さらにシートを開いている間に
 *   差し替わると、結果を受け取るはずの画面が消えて案内が捨てられた。
 *   ここに持てば、どちらの画面から押しても、差し替わったあとの画面が同じ案内を出せる。
 */
import { useSyncExternalStore } from "react";
import type { LoginMethod, LoginNotice } from "@/components/organisms/login-recover-panel";
import type { AuthState, LoginOutcome } from "@/lib/auth-context";

export type LoginAttemptState = {
  busy: LoginMethod | null;
  notice: LoginNotice | null;
};

let state: LoginAttemptState = { busy: null, notice: null };
const listeners = new Set<() => void>();

function setState(patch: Partial<LoginAttemptState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLoginAttemptState(): LoginAttemptState {
  return state;
}

/** 結果から案内を決める（純関数）。null は案内を出さない（signed-in / redirected は画面遷移側に任せる）。 */
export function noticeForOutcome(outcome: LoginOutcome, method: LoginMethod): LoginNotice | null {
  if (outcome === "cancelled") return { kind: "cancelled", method };
  if (outcome === "not-ready" || outcome === "error") return { kind: "failed", method };
  return null;
}

/**
 * ログインを1回始める。押している間にもう一度押されたら何もしない。
 * 結果は画面が差し替わっていても、ここに残る（次に描かれた画面が拾う）。
 */
export async function startLoginAttempt(
  login: AuthState["login"],
  method: LoginMethod,
): Promise<void> {
  if (state.busy) return;
  setState({ notice: null, busy: method });
  try {
    let outcome: LoginOutcome;
    try {
      outcome = await login(undefined, false, method);
    } catch {
      outcome = "error";
    }
    setState({ notice: noticeForOutcome(outcome, method) });
  } finally {
    setState({ busy: null });
  }
}

export function clearLoginNotice(): void {
  if (state.notice) setState({ notice: null });
}

/** テスト用: 状態を最初に戻す。 */
export function resetLoginAttemptForTest(): void {
  state = { busy: null, notice: null };
  for (const l of listeners) l();
}

export function useLoginAttempt(): LoginAttemptState {
  return useSyncExternalStore(subscribe, getLoginAttemptState, getLoginAttemptState);
}
