import { describe, it, expect, vi } from "vitest";

vi.mock("expo-router", () => ({ router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() } }));
vi.mock("react-native", () => ({ Platform: { OS: "ios" }, Linking: { openURL: vi.fn(() => Promise.resolve()) } }));

import {
  NATIVE_SUBPAGE_DEFAULT_TITLE,
  backOrReplaceHome,
  resolveNativeSubpageBar,
} from "@/lib/navigation/native-subpage-bar";
import { resolveInAppPageRoute } from "@/lib/navigation/in-app-page-link";

describe("resolveNativeSubpageBar（タブ外の画面の戻る帯）", () => {
  const base = { platform: "ios", withChrome: false, inTabs: false };

  it("画面名が無くても帯を出し、アプリ名を出す（相手のページに戻るボタンが無かった）", () => {
    expect(resolveNativeSubpageBar(base)).toEqual({ show: true, title: NATIVE_SUBPAGE_DEFAULT_TITLE });
  });
  it("nativeTitle → headerTitle の順で画面名を使う", () => {
    expect(resolveNativeSubpageBar({ ...base, nativeTitle: "プレミアム", headerTitle: "x" }).title).toBe("プレミアム");
    expect(resolveNativeSubpageBar({ ...base, headerTitle: "訪問申告" }).title).toBe("訪問申告");
    expect(resolveNativeSubpageBar({ ...base, nativeTitle: "  " }).title).toBe(NATIVE_SUBPAGE_DEFAULT_TITLE);
  });
  it("Android でも出す", () => {
    expect(resolveNativeSubpageBar({ ...base, platform: "android" }).show).toBe(true);
  });
  it("Web・タブの中・Web 用ヘッダー付き・自前の戻るボタンがある画面では出さない", () => {
    expect(resolveNativeSubpageBar({ ...base, platform: "web" }).show).toBe(false);
    expect(resolveNativeSubpageBar({ ...base, inTabs: true }).show).toBe(false);
    expect(resolveNativeSubpageBar({ ...base, withChrome: true }).show).toBe(false);
    expect(resolveNativeSubpageBar({ ...base, hideNativeSubpageBar: true }).show).toBe(false);
  });
});

describe("backOrReplaceHome（戻る）", () => {
  it("履歴があれば戻る", () => {
    const nav = { canGoBack: () => true, back: vi.fn(), replaceHome: vi.fn() };
    expect(backOrReplaceHome(nav)).toBe("back");
    expect(nav.back).toHaveBeenCalledOnce();
    expect(nav.replaceHome).not.toHaveBeenCalled();
  });
  it("共有リンク・通知から直接開いた（履歴なし）ときはホームに置き換える", () => {
    const nav = { canGoBack: () => false, back: vi.fn(), replaceHome: vi.fn() };
    expect(backOrReplaceHome(nav)).toBe("home");
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.replaceHome).toHaveBeenCalledOnce();
  });
  it("canGoBack が例外を投げてもホームへ", () => {
    const nav = {
      canGoBack: () => {
        throw new Error("no navigator");
      },
      back: vi.fn(),
      replaceHome: vi.fn(),
    };
    expect(backOrReplaceHome(nav)).toBe("home");
  });
});

describe("resolveInAppPageRoute（自分のページはアプリ内で開く）", () => {
  it.each([
    ["https://surechigai.kimito.link/terms", "/terms"],
    ["https://surechigai.kimito.link/privacy/", "/privacy"],
    ["https://surechigai.kimito.link/support?from=app#faq", "/support"],
    ["https://surechigai.kimito.link/deletion", "/deletion"],
    ["/terms", "/terms"],
  ])("%s → %s", (url, route) => {
    expect(resolveInAppPageRoute(url)).toBe(route);
  });
  it.each([
    ["https://surechigai.kimito.link/mypage"],
    ["https://evil.example/terms"],
    ["https://kimito.link/terms"],
    ["mailto:support@example.com"],
    ["not a url"],
    [""],
  ])("%s はアプリ内で開かない", (url) => {
    expect(resolveInAppPageRoute(url)).toBeNull();
  });
});
