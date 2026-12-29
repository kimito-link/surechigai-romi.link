/**
 * アプリ（iOS/Android）の X・Apple・kimito.link ログインから `surechigai://oauth-native-callback` へ戻ってきたときに、
 * どうするかを決める純関数と、ログイン中かどうかの印。React Native や Clerk には依存しない（vitest で直接テストする）。
 *
 * ★なぜ要るか（2026-12-29 Android 1.0.6 の実機の記録）:
 *   X の認可画面（Chrome）を開いている間に端末のメモリが足りなくなり、Android が裏のアプリを終了させた。
 *   認可のあとの戻り（surechigai://oauth-native-callback?rotating_token_nonce=…）はアプリに届いたが、
 *   アプリは起動しなおしで、待っていたログインの手続き（useOAuth の startOAuthFlow）が一緒に消えた。
 *   さらに戻り先に当たる画面が app/ に無く、Expo Router の「見つかりません（404）」が一瞬出てから、
 *   何の案内も無くログインしていないトップになった。
 *
 * ★起動しなおしのあとに続けてよいのは、次を全部満たすときだけ:
 *   - この端末でログインを始めた印（pending）があり、15 分以内
 *   - 戻りの種類（Clerk の rotating_token_nonce）と、始めた方法（X / Apple）が合う
 *   - 端末に残っている Clerk の sign-in が、その方法の途中（needs_first_factor）で、印より後に作られた
 *   続きは Clerk 自身の照合（signIn.reload({ rotatingTokenNonce })。nonce はこの端末の Clerk クライアントの
 *   sign-in に結び付いている）に任せる。useOAuth の startOAuthFlow が戻りを受けたあとにする処理と同じ。
 *   kimito.link の ticket は、この端末が始めた手続きかを照合できる値が無いので、起動しなおしのあとは使わず、
 *   もう一度ログインしてもらう。
 */

export const NATIVE_OAUTH_CALLBACK_HOST = "oauth-native-callback";

/** ログインを始めた印を端末に置くキー（AsyncStorage）。 */
export const PENDING_NATIVE_OAUTH_KEY = "surechigai:pending-native-oauth";

/** 印の有効期限。X・Apple の認可を終えるのに十分で、古い戻りを使わない長さ。 */
export const PENDING_NATIVE_OAUTH_MAX_AGE_MS = 15 * 60 * 1000;

/** 端末とサーバーの時計のずれを見込む幅。 */
const CLOCK_SKEW_MS = 2 * 60 * 1000;

/**
 * アプリへの戻りの URL か（surechigai://oauth-native-callback…）。中身の照合はしない（戻り先の画面がする）。
 * app/+native-intent.tsx が、起動しなおしのときに Android が渡し損ねた戻りを拾うのに使う。
 */
export function isNativeOAuthCallbackUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "surechigai:" && url.hostname === NATIVE_OAUTH_CALLBACK_HOST && (url.pathname === "" || url.pathname === "/");
  } catch {
    return false;
  }
}

export type NativeOAuthStrategy = "oauth_x" | "oauth_apple" | "kimito";

export type PendingNativeOAuth = {
  strategy: NativeOAuthStrategy;
  startedAt: number;
};

export type NativeOAuthCallback =
  | { kind: "clerk"; rotatingTokenNonce: string }
  | { kind: "kimito"; ticket: string };

const TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,2048}$/;

function first(value: string | string[] | undefined | null): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return typeof value === "string" ? value : null;
}

/**
 * 戻り先の画面が受け取った検索パラメータから、戻りの種類を読む。
 * 値の形が違ったら null（使わない）。kimito の ticket はほかのキーが混ざっていても null。
 */
export function parseNativeOAuthCallbackParams(
  params: Record<string, string | string[] | undefined>,
): NativeOAuthCallback | null {
  const keys = Object.keys(params).filter((key) => params[key] !== undefined);
  // kimito.link の戻りは ticket だけ（shared/kimito-native-auth.ts の isOwnNativeCallbackUrl と同じ決まり）。
  if (keys.includes("ticket")) {
    const ticket = first(params.ticket);
    return keys.length === 1 && ticket && TOKEN_PATTERN.test(ticket) ? { kind: "kimito", ticket } : null;
  }
  // Clerk の戻りは rotating_token_nonce を使う（ほかのキーは使わない。useOAuth も nonce だけを読む）。
  const nonce = first(params.rotating_token_nonce);
  if (nonce && TOKEN_PATTERN.test(nonce)) {
    return { kind: "clerk", rotatingTokenNonce: nonce };
  }
  return null;
}

export function serializePendingNativeOAuth(pending: PendingNativeOAuth): string {
  return JSON.stringify(pending);
}

export function parsePendingNativeOAuth(raw: string | null | undefined): PendingNativeOAuth | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingNativeOAuth>;
    if (
      (value.strategy === "oauth_x" || value.strategy === "oauth_apple" || value.strategy === "kimito") &&
      typeof value.startedAt === "number" &&
      Number.isFinite(value.startedAt)
    ) {
      return { strategy: value.strategy, startedAt: value.startedAt };
    }
  } catch {
    // 壊れた印は無いものとして扱う
  }
  return null;
}

export function isPendingFresh(pending: PendingNativeOAuth | null, now: number): pending is PendingNativeOAuth {
  if (!pending) return false;
  const age = now - pending.startedAt;
  return age >= -CLOCK_SKEW_MS && age <= PENDING_NATIVE_OAUTH_MAX_AGE_MS;
}

export type NativeOAuthCallbackAction =
  /** この起動のなかでログインの手続きが待っている。終わるまで待つ（ふつうの戻り）。 */
  | { kind: "wait" }
  /** もうログインしている。先へ進める。 */
  | { kind: "done" }
  /** 起動しなおしのあと。Clerk の sign-in を照合してから続ける。 */
  | { kind: "resume"; strategy: "oauth_x" | "oauth_apple"; rotatingTokenNonce: string }
  /** 安全に続けられない。案内を出して、もう一度ログインしてもらう。 */
  | { kind: "retry"; reason: "invalid-callback" | "not-started" | "expired" | "mismatch" | "kimito-restart" };

export function decideNativeOAuthCallbackAction(input: {
  callback: NativeOAuthCallback | null;
  pending: PendingNativeOAuth | null;
  now: number;
  loginInFlight: boolean;
  isAuthenticated: boolean;
}): NativeOAuthCallbackAction {
  if (input.loginInFlight) return { kind: "wait" };
  if (input.isAuthenticated) return { kind: "done" };
  if (!input.callback) return { kind: "retry", reason: "invalid-callback" };
  if (!input.pending) return { kind: "retry", reason: "not-started" };
  if (!isPendingFresh(input.pending, input.now)) return { kind: "retry", reason: "expired" };
  if (input.callback.kind === "kimito" || input.pending.strategy === "kimito") {
    return input.callback.kind === "kimito" && input.pending.strategy === "kimito"
      ? { kind: "retry", reason: "kimito-restart" }
      : { kind: "retry", reason: "mismatch" };
  }
  return {
    kind: "resume",
    strategy: input.pending.strategy,
    rotatingTokenNonce: input.callback.rotatingTokenNonce,
  };
}

/** Clerk の sign-in のうち、照合に使う所だけ。 */
export type SignInSnapshot = {
  id?: string | null;
  status?: string | null;
  createdAt?: Date | number | string | null;
  firstFactorVerification?: { strategy?: string | null; status?: string | null } | null;
};

/**
 * 端末に残っている Clerk の sign-in が、この端末で始めた X / Apple の手続きの途中か。
 * 違えば続けない（別の手続きや、古い手続きに戻りを当てない）。
 */
export function canResumeSignIn(
  signIn: SignInSnapshot | null | undefined,
  pending: PendingNativeOAuth,
  strategy: "oauth_x" | "oauth_apple",
): boolean {
  if (!signIn || !signIn.id) return false;
  if (pending.strategy !== strategy) return false;
  if (signIn.status !== "needs_first_factor") return false;
  if (signIn.firstFactorVerification?.strategy !== strategy) return false;
  const created =
    signIn.createdAt instanceof Date
      ? signIn.createdAt.getTime()
      : typeof signIn.createdAt === "number"
        ? signIn.createdAt
        : typeof signIn.createdAt === "string"
          ? Date.parse(signIn.createdAt)
          : Number.NaN;
  if (!Number.isFinite(created)) return false;
  return created >= pending.startedAt - CLOCK_SKEW_MS;
}

/* ───────── この起動のなかでログインの手続きが待っているか（メモリだけ。起動しなおしで消える） ───────── */

let inFlight = 0;
const inFlightListeners = new Set<() => void>();

export function markNativeLoginStarted(): void {
  inFlight += 1;
  for (const l of inFlightListeners) l();
}

export function markNativeLoginFinished(): void {
  inFlight = Math.max(0, inFlight - 1);
  for (const l of inFlightListeners) l();
}

export function isNativeLoginInFlight(): boolean {
  return inFlight > 0;
}

export function subscribeNativeLoginInFlight(listener: () => void): () => void {
  inFlightListeners.add(listener);
  return () => {
    inFlightListeners.delete(listener);
  };
}

/** テスト用 */
export function resetNativeLoginInFlightForTest(): void {
  inFlight = 0;
  inFlightListeners.clear();
}
