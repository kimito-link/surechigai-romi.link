/**
 * 課金の入口とプレミアムの効果は Web だけ（docs/ENTITLEMENTS.md 鉄則、2026-12-05 課金会議）。
 * iOS/Android で課金文言を出したり、Web で買った効果をアプリで効かせたりすると
 * App Review 3.1.1 / 3.1.3(b)・PR #123 の審査条件・Play の規約に触れうるので、ソースで固定する。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeFunnelEvent } from "../modules/encounter/core/funnel";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

describe("課金は Web だけ", () => {
  it("/premium は Web 以外ではマイページへ戻す", () => {
    expect(read("app/premium.tsx")).toContain('if (Platform.OS !== "web") return <Redirect');
  });

  it("マイページのプレミアム行は Web だけ", () => {
    const src = read("components/mypage/mypage-screen-view.tsx");
    const i = src.indexOf("navigate.toPremium(");
    expect(i).toBeGreaterThan(0);
    expect(src.slice(Math.max(0, i - 400), i)).toContain('Platform.OS === "web" && (');
  });

  it("広告非表示は platform=web のときだけ効く", () => {
    expect(read("server/routers/ads.ts")).toContain('input.platform === "web" && (await isUserPremium(');
  });

  it("ふり返り画面に課金の文言を入れない（iOS でも出すため）", () => {
    const src = read("app/review.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/プレミアム|サポーター|toPremium|有料|課金/);
  });
});

describe("北極星指標の計測", () => {
  it("map_share と share_view_u を数えられる", () => {
    expect(normalizeFunnelEvent({ step: "map_share", entry: "checkin" })).toEqual({ step: "map_share", entry: "checkin" });
    expect(normalizeFunnelEvent({ step: "map_share", entry: "mypage" })).toEqual({ step: "map_share", entry: "mypage" });
    expect(normalizeFunnelEvent({ step: "share_view_u" })).toEqual({ step: "share_view_u", entry: "none" });
  });
});
