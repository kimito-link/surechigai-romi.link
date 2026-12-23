import { describe, it, expect, vi, beforeEach } from "vitest";

const push = vi.fn();
vi.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => push(...a), replace: vi.fn(), back: vi.fn() } }));
const openURL = vi.fn(() => Promise.resolve());
vi.mock("react-native", () => ({ Platform: { OS: "ios" }, Linking: { openURL: (...a: unknown[]) => openURL(...(a as [])) } }));

import { openAppPage, resolveInAppPageRoute } from "@/lib/navigation/in-app-page-link";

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

describe("openAppPage（アプリ）", () => {
  beforeEach(() => {
    push.mockClear();
    openURL.mockClear();
  });
  it("利用規約はブラウザではなくアプリの画面を開く", () => {
    openAppPage("https://surechigai.kimito.link/terms");
    expect(push).toHaveBeenCalledWith("/terms");
    expect(openURL).not.toHaveBeenCalled();
  });
  it("アプリに無いページ（メールなど）は外で開く", () => {
    openAppPage("mailto:support@example.com");
    expect(push).not.toHaveBeenCalled();
    expect(openURL).toHaveBeenCalledWith("mailto:support@example.com");
  });
});
