import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  NATIVE_OAUTH_CALLBACK_HOST,
  PENDING_NATIVE_OAUTH_MAX_AGE_MS,
  canResumeSignIn,
  isUsableSignInId,
  signInMismatchReason,
  decideNativeOAuthCallbackAction,
  isNativeLoginInFlight,
  isNativeOAuthCallbackUrl,
  markNativeLoginFinished,
  markNativeLoginStarted,
  parseNativeOAuthCallbackParams,
  parsePendingNativeOAuth,
  resetNativeLoginInFlightForTest,
  serializePendingNativeOAuth,
  subscribeNativeLoginInFlight,
  type PendingNativeOAuth,
} from "../lib/auth/native-oauth-callback";
import { NATIVE_OAUTH_CALLBACK_PATH } from "../lib/auth/native-redirect";

const ROOT = join(__dirname, "..");
const NOW = Date.parse("2026-12-29T01:37:26Z");
const NONCE = "abcDEF123_nonce-value";
const pendingX: PendingNativeOAuth = { strategy: "oauth_x", startedAt: NOW - 60_000 };

// 2026-12-29 Android 1.0.6: 認可の途中でアプリが終了させられ、戻ったら 404 → 未ログインのトップだった。
describe("戻り先の画面がある（404 を出さない）", () => {
  it("app/oauth-native-callback.tsx が、アプリの戻り先のパスと同じ名前である", () => {
    expect(NATIVE_OAUTH_CALLBACK_HOST).toBe(NATIVE_OAUTH_CALLBACK_PATH);
    expect(existsSync(join(ROOT, "app", `${NATIVE_OAUTH_CALLBACK_PATH}.tsx`))).toBe(true);
  });

  it("戻り先の画面は completeNativeOAuthCallback を呼び、続けられないときの案内を持つ", () => {
    const src = readFileSync(join(ROOT, "app/oauth-native-callback.tsx"), "utf8");
    expect(src).toContain("completeNativeOAuthCallback");
    expect(src).toContain("ログインが途中で止まりました");
    expect(src).toContain("もう一度ログインする");
  });

  // エミュレータ（シナリオ C）で、続きが Clerk に断られても「仕上げています…」のまま止まった。
  // 続きの処理が立てる「ログイン中」の印で効果が作り直され、効果ごとの印で結果を捨てていた。
  it("続きの結果は、効果の作り直しでは捨てず、画面が消えたときだけ捨てる", () => {
    const src = readFileSync(join(ROOT, "app/oauth-native-callback.tsx"), "utf8");
    expect(src).toMatch(/if \(!mountedRef\.current\) return;/);
    expect(src).not.toMatch(/let alive = true/);
  });

  it("ログインを始めるとき印を置き、ログインできたら消す（clerk-auth-bridge）", () => {
    const src = readFileSync(join(ROOT, "components/providers/clerk-auth-bridge.tsx"), "utf8");
    expect(src).toMatch(/markNativeLoginStarted\(\);\s*await savePendingNativeOAuth\(/);
    expect(src).toContain("markNativeLoginFinished();");
    expect(src.match(/await clearPendingNativeOAuth\(\);\s*return "signed-in";/g)?.length).toBeGreaterThanOrEqual(2);
    // 起動しなおしのあとは、照合してから Clerk 自身の照合（nonce）で続ける
    expect(src).toMatch(/signInMismatchReason\(signIn, pending, action\.strategy, Date\.now\(\)\)/);
    expect(src).toMatch(/attachSignInIdToPendingNativeOAuth\(id\)/);
    expect(src).toMatch(/signIn\.reload\(\{ rotatingTokenNonce: action\.rotatingTokenNonce \}\)/);
  });
});

describe("起動しなおしで Android が渡し損ねた戻りを拾う（app/+native-intent.tsx）", () => {
  it("+native-intent が、Android の最初の画面のときだけ expo-linking の最新 URL を見る", () => {
    const src = readFileSync(join(ROOT, "app/+native-intent.tsx"), "utf8");
    expect(src).toMatch(/export function redirectSystemPath/);
    expect(src).toMatch(/if \(!initial \|\| Platform\.OS !== "android"\) return path;/);
    expect(src).toContain("Linking.getLinkingURL()");
    expect(src).toContain("isNativeOAuthCallbackUrl(latest)");
  });

  it("isNativeOAuthCallbackUrl は自分の戻りだけ", () => {
    expect(isNativeOAuthCallbackUrl(`surechigai://oauth-native-callback?rotating_token_nonce=${NONCE}`)).toBe(true);
    expect(isNativeOAuthCallbackUrl("surechigai://oauth-native-callback")).toBe(true);
    for (const bad of [
      null,
      "",
      "surechigai://sign-in",
      "surechigai://evil/oauth-native-callback",
      "surechigai://oauth-native-callback/extra",
      "https://oauth-native-callback/",
      "other://oauth-native-callback",
      "not a url",
    ]) {
      expect(isNativeOAuthCallbackUrl(bad)).toBe(false);
    }
  });
});

describe("parseNativeOAuthCallbackParams", () => {
  it("Clerk の戻り（rotating_token_nonce）を読む", () => {
    expect(parseNativeOAuthCallbackParams({ rotating_token_nonce: NONCE })).toEqual({
      kind: "clerk",
      rotatingTokenNonce: NONCE,
    });
  });

  it("kimito.link の戻り（ticket だけ）を読む", () => {
    expect(parseNativeOAuthCallbackParams({ ticket: "tkt_12345678" })).toEqual({ kind: "kimito", ticket: "tkt_12345678" });
    expect(parseNativeOAuthCallbackParams({ ticket: "tkt_12345678", x: "1" })).toBeNull();
  });

  it("形の違う値・空は使わない", () => {
    for (const bad of [
      {},
      { rotating_token_nonce: "" },
      { rotating_token_nonce: "short" },
      { rotating_token_nonce: "has space in it" },
      { rotating_token_nonce: "x".repeat(3000) },
      { rotating_token_nonce: "abc%2F..%2Fevil" },
      { rotating_token_nonce: "line\nbreak12" },
      { ticket: "<script>alert(1)</script>" },
    ]) {
      expect(parseNativeOAuthCallbackParams(bad)).toBeNull();
    }
  });
});

describe("parsePendingNativeOAuth", () => {
  it("置いた印を読み戻せる", () => {
    expect(parsePendingNativeOAuth(serializePendingNativeOAuth(pendingX))).toEqual(pendingX);
  });
  it("壊れた印・知らない方法は無いものとして扱う", () => {
    expect(parsePendingNativeOAuth(null)).toBeNull();
    expect(parsePendingNativeOAuth("{")).toBeNull();
    expect(parsePendingNativeOAuth(JSON.stringify({ strategy: "oauth_google", startedAt: NOW }))).toBeNull();
    expect(parsePendingNativeOAuth(JSON.stringify({ strategy: "oauth_x", startedAt: "now" }))).toBeNull();
  });
});

describe("decideNativeOAuthCallbackAction", () => {
  const base = {
    callback: { kind: "clerk" as const, rotatingTokenNonce: NONCE },
    pending: pendingX,
    now: NOW,
    loginInFlight: false,
    isAuthenticated: false,
  };

  it("この起動のなかでログインが待っていれば、その手続きに任せる（ふつうの戻り）", () => {
    expect(decideNativeOAuthCallbackAction({ ...base, loginInFlight: true })).toEqual({ kind: "wait" });
  });

  it("もうログインしていれば先へ進める", () => {
    expect(decideNativeOAuthCallbackAction({ ...base, isAuthenticated: true })).toEqual({ kind: "done" });
  });

  it("起動しなおしのあと、印が新しく方法が合えば続ける", () => {
    expect(decideNativeOAuthCallbackAction(base)).toEqual({
      kind: "resume",
      strategy: "oauth_x",
      rotatingTokenNonce: NONCE,
    });
    expect(
      decideNativeOAuthCallbackAction({ ...base, pending: { strategy: "oauth_apple", startedAt: NOW - 1000 } }),
    ).toMatchObject({ kind: "resume", strategy: "oauth_apple" });
  });

  it("印が無い（この端末で始めていない＝外から開かれた）なら続けない", () => {
    expect(decideNativeOAuthCallbackAction({ ...base, pending: null })).toEqual({ kind: "retry", reason: "not-started" });
  });

  it("印が古い・未来すぎるなら続けない", () => {
    expect(
      decideNativeOAuthCallbackAction({
        ...base,
        pending: { strategy: "oauth_x", startedAt: NOW - PENDING_NATIVE_OAUTH_MAX_AGE_MS - 1 },
      }),
    ).toEqual({ kind: "retry", reason: "expired" });
    expect(
      decideNativeOAuthCallbackAction({ ...base, pending: { strategy: "oauth_x", startedAt: NOW + 10 * 60_000 } }),
    ).toEqual({ kind: "retry", reason: "expired" });
  });

  it("戻りの形が違えば続けない", () => {
    expect(decideNativeOAuthCallbackAction({ ...base, callback: null })).toEqual({
      kind: "retry",
      reason: "invalid-callback",
    });
  });

  it("kimito.link の ticket は、起動しなおしのあとは使わない（照合できる値が無い）", () => {
    expect(
      decideNativeOAuthCallbackAction({
        ...base,
        callback: { kind: "kimito", ticket: "tkt_12345678" },
        pending: { strategy: "kimito", startedAt: NOW - 1000 },
      }),
    ).toEqual({ kind: "retry", reason: "kimito-restart" });
    expect(
      decideNativeOAuthCallbackAction({ ...base, callback: { kind: "kimito", ticket: "tkt_12345678" } }),
    ).toEqual({ kind: "retry", reason: "mismatch" });
    expect(
      decideNativeOAuthCallbackAction({ ...base, pending: { strategy: "kimito", startedAt: NOW - 1000 } }),
    ).toEqual({ kind: "retry", reason: "mismatch" });
  });
});

describe("canResumeSignIn", () => {
  const pendingWithId = { ...pendingX, signInId: "sia_1" };
  const signIn = {
    id: "sia_1",
    status: "needs_first_factor",
    firstFactorVerification: { strategy: "oauth_x", status: "unverified", expireAt: new Date(NOW + 5 * 60_000) },
  };

  it("印に残した sign-in と同じで、X の手続きの途中なら続けてよい", () => {
    expect(canResumeSignIn(signIn, pendingWithId, "oauth_x", NOW)).toBe(true);
    expect(canResumeSignIn({ ...signIn, status: "needs_identifier" }, pendingWithId, "oauth_x", NOW)).toBe(true);
    expect(signInMismatchReason(signIn, pendingWithId, "oauth_x", NOW)).toBeNull();
  });

  it("印に id が無い・別の sign-in・終わっている・別の方法・認可の期限切れは続けない", () => {
    expect(signInMismatchReason(null, pendingWithId, "oauth_x", NOW)).toBe("no-sign-in");
    expect(signInMismatchReason({ ...signIn, id: null }, pendingWithId, "oauth_x", NOW)).toBe("no-sign-in");
    expect(signInMismatchReason(signIn, pendingX, "oauth_x", NOW)).toBe("no-sign-in-id");
    expect(signInMismatchReason({ ...signIn, id: "sia_2" }, pendingWithId, "oauth_x", NOW)).toBe("other-sign-in");
    expect(signInMismatchReason({ ...signIn, status: "complete" }, pendingWithId, "oauth_x", NOW)).toBe("status:complete");
    expect(
      signInMismatchReason(
        { ...signIn, firstFactorVerification: { strategy: "oauth_apple" } },
        pendingWithId,
        "oauth_x",
        NOW,
      ),
    ).toBe("verification-strategy:oauth_apple");
    expect(
      signInMismatchReason(
        { ...signIn, firstFactorVerification: { ...signIn.firstFactorVerification, status: "verified" } },
        pendingWithId,
        "oauth_x",
        NOW,
      ),
    ).toBe("verification-status:verified");
    expect(
      signInMismatchReason(signIn, { strategy: "oauth_apple", startedAt: NOW - 60_000, signInId: "sia_1" }, "oauth_x", NOW),
    ).toBe("strategy");
    expect(
      signInMismatchReason(
        { ...signIn, firstFactorVerification: { ...signIn.firstFactorVerification, expireAt: new Date(NOW - 10 * 60_000) } },
        pendingWithId,
        "oauth_x",
        NOW,
      ),
    ).toBe("expired");
  });

  it("印の sign-in の id は形を確かめてから読む", () => {
    expect(parsePendingNativeOAuth(JSON.stringify({ ...pendingX, signInId: "sia_1" }))).toEqual(pendingWithId);
    expect(parsePendingNativeOAuth(JSON.stringify({ ...pendingX, signInId: "x y" }))).toEqual(pendingX);
    expect(isUsableSignInId("sia_2abcDEF")).toBe(true);
    expect(isUsableSignInId("../x")).toBe(false);
  });
});

describe("この起動のなかでログインが待っている印", () => {
  afterEach(() => resetNativeLoginInFlightForTest());

  it("始める→終わるで切り替わり、待っている画面に知らせる", () => {
    let calls = 0;
    const unsubscribe = subscribeNativeLoginInFlight(() => {
      calls += 1;
    });
    expect(isNativeLoginInFlight()).toBe(false);
    markNativeLoginStarted();
    expect(isNativeLoginInFlight()).toBe(true);
    markNativeLoginFinished();
    expect(isNativeLoginInFlight()).toBe(false);
    markNativeLoginFinished();
    expect(isNativeLoginInFlight()).toBe(false);
    unsubscribe();
    markNativeLoginStarted();
    expect(calls).toBe(3);
  });
});
