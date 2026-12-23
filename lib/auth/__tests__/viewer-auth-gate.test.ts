import { describe, it, expect } from "vitest";
import { resolveViewerAuthGate } from "@/lib/auth/viewer-auth-gate";
import { decideQueryCacheReset } from "@/lib/auth/query-cache-owner";

describe("resolveViewerAuthGate（未ログイン向け表示を出してよいか）", () => {
  it.each(["ios", "android"])("%s: ログイン済みなら member（以前は常に未ログイン扱いだった）", (platform) => {
    expect(resolveViewerAuthGate({ platform, isAuthReady: true, isAuthenticated: true })).toBe("member");
  });

  it.each(["ios", "android"])("%s: 確認中は checking（ログインの案内を出さない）", (platform) => {
    expect(resolveViewerAuthGate({ platform, isAuthReady: false, isAuthenticated: false })).toBe("checking");
  });

  it.each(["ios", "android"])("%s: 確認が終わって未ログインなら guest", (platform) => {
    expect(resolveViewerAuthGate({ platform, isAuthReady: true, isAuthenticated: false })).toBe("guest");
  });

  it("ネイティブは localStorage の判定を見ない", () => {
    expect(
      resolveViewerAuthGate({ platform: "ios", isAuthReady: true, isAuthenticated: false, webStorageSession: true }),
    ).toBe("guest");
  });

  describe("Web の /u/*（Clerk を読まない軽量版でも開く）", () => {
    it("localStorage を読む前は checking", () => {
      expect(
        resolveViewerAuthGate({ platform: "web", isAuthReady: true, isAuthenticated: false, webStorageSession: null }),
      ).toBe("checking");
    });
    it("localStorage にセッションがあれば member（GuestAuthProvider は常に未ログインを返す）", () => {
      expect(
        resolveViewerAuthGate({ platform: "web", isAuthReady: true, isAuthenticated: false, webStorageSession: true }),
      ).toBe("member");
    });
    it("どちらも無ければ guest", () => {
      expect(
        resolveViewerAuthGate({ platform: "web", isAuthReady: true, isAuthenticated: false, webStorageSession: false }),
      ).toBe("guest");
    });
    it("Clerk 側がログイン済みなら localStorage が無くても member", () => {
      expect(
        resolveViewerAuthGate({ platform: "web", isAuthReady: true, isAuthenticated: true, webStorageSession: false }),
      ).toBe("member");
    });
  });

  it("Web でも localStorage を渡さない画面は useAuth() だけで決める", () => {
    expect(resolveViewerAuthGate({ platform: "web", isAuthReady: false, isAuthenticated: false })).toBe("checking");
    expect(resolveViewerAuthGate({ platform: "web", isAuthReady: true, isAuthenticated: false })).toBe("guest");
  });
});

describe("decideQueryCacheReset（前の人のキャッシュを捨てるか）", () => {
  it("確認中・復元中は待つ", () => {
    expect(decideQueryCacheReset({ isReady: false, currentOwner: null, storedOwner: "clerk:a" })).toEqual({
      action: "wait",
    });
  });
  it("ログアウト（A → 未ログイン）は捨てる", () => {
    expect(decideQueryCacheReset({ isReady: true, currentOwner: null, storedOwner: "clerk:a" })).toEqual({
      action: "clear",
      nextOwner: null,
    });
  });
  it("アカウント切り替え（A → B）は捨てる", () => {
    expect(decideQueryCacheReset({ isReady: true, currentOwner: "clerk:b", storedOwner: "clerk:a" })).toEqual({
      action: "clear",
      nextOwner: "clerk:b",
    });
  });
  it("同じ人のままなら残す（オフラインの表示を守る）", () => {
    expect(decideQueryCacheReset({ isReady: true, currentOwner: "clerk:a", storedOwner: "clerk:a" })).toEqual({
      action: "keep",
      nextOwner: "clerk:a",
    });
  });
  it("未ログイン → ログインは残す（公開データだけ。取り直しは AuthQuerySync）", () => {
    expect(decideQueryCacheReset({ isReady: true, currentOwner: "clerk:a", storedOwner: null })).toEqual({
      action: "keep",
      nextOwner: "clerk:a",
    });
  });
});
