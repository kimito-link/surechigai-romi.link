import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" }, StyleSheet: { create: (s: unknown) => s }, Pressable: "Pressable", Text: "Text", View: "View", Share: { share: vi.fn() }, Linking: { openURL: vi.fn() } }));
vi.mock("expo-router", () => ({ router: { navigate: vi.fn() } }));
vi.mock("expo-haptics", () => ({ impactAsync: vi.fn(), ImpactFeedbackStyle: { Medium: "medium", Light: "light" } }));
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn() }));
vi.mock("@/lib/icons/material-icons", () => ({ default: "Icon" }));

const { shouldShowFirstCheckinShare } = await import("@/components/post/first-checkin-share-card");

describe("ホームの「現在地を登録してシェア」を出す条件", () => {
  it("足あとが1件も無い人にだけ出す", () => {
    expect(shouldShowFirstCheckinShare({ locations: [] })).toBe(true);
  });
  it("足あとがある人（使っている人）には出さない", () => {
    expect(shouldShowFirstCheckinShare({ locations: [{ id: 1 }] })).toBe(false);
  });
  it("読み込み中は出さない（チラつかせない）", () => {
    expect(shouldShowFirstCheckinShare(undefined)).toBe(false);
    expect(shouldShowFirstCheckinShare(null)).toBe(false);
  });
});
