/**
 * 居場所の ON/OFF を、マイページで「ぱっと見て」分かる場所に置く。
 *
 * ★2026-12-29 りんくさん（Android 1.0.6）:「マイページ見たけど居場所の ON/OFF がぱっと分かりづらい」。
 *   スイッチがマイページ最下部の閉じた「設定」の中にあり、OFF の線は白地にほぼ見えなかった。
 *   ヘッダーのバッジも ON のときしか出ず、押しても何も起きなかった。
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("@/lib/trpc", () => ({ trpc: {} }));
vi.mock("@/hooks/use-my-signal", () => ({ useMySignal: () => ({}) }));
vi.mock("@/lib/navigation", () => ({ navigate: {} }));
vi.mock("@/components/molecules/map-tile", () => ({ MapTile: () => null }));
vi.mock("@/components/organisms/precision-tile-map", () => ({ getVisibleTiles: () => ({}), projectPoint: () => ({}) }));
vi.mock("@/lib/icons/material-icons", () => ({ default: () => null }));
vi.mock("expo-image", () => ({ Image: () => null }));
vi.mock("react-native", () => ({
  View: () => null, Text: () => null, Pressable: () => null, Switch: () => null,
  StyleSheet: { create: (s: unknown) => s },
}));

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

describe("マイページの居場所カード", () => {
  it("プロフィールのすぐ下（設定の折りたたみより上）にあり、設定の中には同じスイッチを置かない", () => {
    const src = read("components/mypage/mypage-screen-view.tsx");
    const card = src.indexOf("<PresenceStatusCard");
    const profile = src.indexOf("{/* プロフィールカード */}");
    const settings = src.indexOf("{/* 設定（折りたたみ） */}");
    expect(card).toBeGreaterThan(profile);
    expect(card).toBeLessThan(settings);
    expect(src.slice(settings)).not.toContain("onValueChange={toggleLivePresence}");
  });

  it("OFF のスイッチは白地で見える濃さ（gray400 #E2E8F0 は不可）", () => {
    const src = read("components/mypage/presence-status-card.tsx");
    expect(src).toContain("false: palette.gray600");
    expect(src).not.toContain("false: palette.gray400");
  });

  it("ヘッダーのバッジは OFF でも出て、押すとマイページへ", () => {
    const src = read("components/organisms/live-presence-badge.tsx");
    expect(src).toContain("居場所OFF");
    expect(src).toContain("navigate.toMypageTab()");
    expect(src).not.toContain("if (!settings?.livePresenceEnabled) return null");
  });

  it("状態は「設定値」ではなく「いま地図に出ているか」で分ける", async () => {
    const { presenceCardState } = await import("@/components/mypage/presence-status-card");
    const base = { settingsLoading: false, isPausing: false, liveEnabled: true, selfVisible: true };
    expect(presenceCardState(base)).toBe("visible");
    expect(presenceCardState({ ...base, selfVisible: false })).toBe("on_hidden");
    expect(presenceCardState({ ...base, liveEnabled: false, selfVisible: false })).toBe("off");
    expect(presenceCardState({ ...base, isPausing: true })).toBe("paused");
    // 読み込み中に「OFF」「出ていません」を一瞬でも出さない
    expect(presenceCardState({ ...base, settingsLoading: true, liveEnabled: false })).toBe("loading");
  });

  it("iOS の残り時間は5分から数える", async () => {
    const { presenceMinutesLeft } = await import("@/components/mypage/presence-status-card");
    const t0 = Date.parse("2026-12-29T10:00:00Z");
    expect(presenceMinutesLeft(new Date(t0).toISOString(), t0 + 2 * 60_000 + 1)).toBe(3);
    expect(presenceMinutesLeft(new Date(t0).toISOString(), t0 + 5 * 60_000)).toBe(0);
  });
});
