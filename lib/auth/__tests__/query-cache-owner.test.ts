import { describe, it, expect } from "vitest";
import { decideQueryCacheReset } from "@/lib/auth/query-cache-owner";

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
  it("記録が無い（仕組みが入る前の保存）は、誰のものか分からないので捨てる", () => {
    expect(decideQueryCacheReset({ isReady: true, currentOwner: "clerk:b", storedOwner: undefined })).toEqual({
      action: "clear",
      nextOwner: "clerk:b",
    });
    expect(decideQueryCacheReset({ isReady: true, currentOwner: null, storedOwner: undefined })).toEqual({
      action: "clear",
      nextOwner: null,
    });
  });
});
