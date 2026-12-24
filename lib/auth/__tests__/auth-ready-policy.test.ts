import { describe, expect, it } from "vitest";
import {
  authReadyTimeoutMs,
  isSignedInForDisplay,
  shouldShowGuestCta,
  shouldWaitForAuthBeforeGuest,
} from "../auth-ready-policy";

const base = { isAuthenticated: false, isAuthReady: true };

describe("authReadyTimeoutMs", () => {
  it("印が無いとき: Web は 1 秒、アプリは 4 秒", () => {
    expect(authReadyTimeoutMs({ platformOs: "web", hasSessionHint: false })).toBe(1000);
    expect(authReadyTimeoutMs({ platformOs: "ios", hasSessionHint: false })).toBe(4000);
    expect(authReadyTimeoutMs({ platformOs: "android", hasSessionHint: false })).toBe(4000);
  });
  it("ログイン済みの印があれば 8 秒まで待つ（Web・アプリとも）", () => {
    expect(authReadyTimeoutMs({ platformOs: "web", hasSessionHint: true })).toBe(8000);
    expect(authReadyTimeoutMs({ platformOs: "ios", hasSessionHint: true })).toBe(8000);
  });
});

describe("shouldWaitForAuthBeforeGuest", () => {
  it("アプリは印が無くても待機画面で待つ（印を持たない版から上げた直後の初回起動）", () => {
    expect(shouldWaitForAuthBeforeGuest({ platformOs: "ios", hasSessionHint: false })).toBe(true);
  });
  it("Web は印があるときだけ待つ", () => {
    expect(shouldWaitForAuthBeforeGuest({ platformOs: "web", hasSessionHint: false })).toBe(false);
    expect(shouldWaitForAuthBeforeGuest({ platformOs: "web", hasSessionHint: true })).toBe(true);
  });
});

describe("shouldShowGuestCta", () => {
  it("アプリでログイン済みなら出さない（iPhone 1.0.3 の相手のページの不具合）", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "ios", isAuthenticated: true })).toBe(false);
  });
  it("アプリで Clerk の読み込み中は出さない", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "android", isAuthReady: false })).toBe(false);
  });
  it("アプリで読み込み後に未ログインなら出す", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "ios" })).toBe(true);
  });
  it("Web の公開ページはログインの印があれば出さない", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", webSessionHint: true })).toBe(false);
  });
  it("Web の公開ページは印が無ければ Clerk を待たずに出す（静的 HTML に誘いを残す）", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", isAuthReady: false, webSessionHint: false })).toBe(true);
  });
  it("Clerk を読む Web の画面（印を渡さない）は確認が終わるまで出さない", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", isAuthReady: false })).toBe(false);
    expect(shouldShowGuestCta({ ...base, platformOs: "web" })).toBe(true);
  });
  it("アプリでは Web の印を見ない", () => {
    expect(isSignedInForDisplay({ ...base, platformOs: "ios", webSessionHint: true })).toBe(false);
  });
});
