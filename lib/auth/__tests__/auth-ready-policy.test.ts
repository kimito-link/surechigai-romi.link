import { describe, expect, it } from "vitest";
import { authReadyTimeoutMs, isSignedInForDisplay, shouldShowGuestCta } from "../auth-ready-policy";

const base = { isAuthenticated: false, isAuthReady: true, webSessionHint: false };

describe("authReadyTimeoutMs", () => {
  it("Web は 1 秒、アプリは 4 秒", () => {
    expect(authReadyTimeoutMs("web")).toBe(1000);
    expect(authReadyTimeoutMs("ios")).toBe(4000);
    expect(authReadyTimeoutMs("android")).toBe(4000);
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
  it("Web はログインの印があれば、Clerk の答えが出るまで出さない", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", webSessionHint: true, isAuthReady: false })).toBe(false);
  });
  it("Web で Clerk が未ログインと答えたら、古い印が残っていても出す", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", webSessionHint: true, isAuthReady: true })).toBe(true);
  });
  it("Web は印が無ければ Clerk を待たずに出す（公開ページは Clerk を読まない）", () => {
    expect(shouldShowGuestCta({ ...base, platformOs: "web", isAuthReady: false })).toBe(true);
  });
  it("アプリでは Web の印を見ない", () => {
    expect(isSignedInForDisplay({ ...base, platformOs: "ios", webSessionHint: true })).toBe(false);
  });
});
