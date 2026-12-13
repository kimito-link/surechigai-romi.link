/**
 * プレミアム画面の「何ができるか」の表示が、実装と食い違わないことを固定する。
 * - 準備中(shipped:false)の特典を「いま使える」側に出さない（不当表示を避ける）
 * - 申し込めないのに「アプリから購入して」と案内しない（アプリ側にも購入手段が無かった 2026-12-13）
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  FREE_FOREVER_FEATURES,
  PREMIUM_FEATURES,
  splitPremiumFeatures,
} from "../lib/premium-catalog";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

describe("特典を「いま使える／準備中」に分ける", () => {
  it("shipped のものだけが「いま使える」に入る", () => {
    const { available, upcoming } = splitPremiumFeatures();
    expect(available.every((f) => f.shipped)).toBe(true);
    expect(upcoming.every((f) => !f.shipped)).toBe(true);
    expect(available.length + upcoming.length).toBe(Object.keys(PREMIUM_FEATURES).length);
  });

  it("いま使えるのは広告非表示と GPX/GeoJSON 書き出し（2026-12-13 時点の実装）", () => {
    expect(splitPremiumFeatures().available.map((f) => f.key)).toEqual(["adFree", "export"]);
  });

  it("shipped を切り替えると、出る側も切り替わる", () => {
    const toggled = { ...PREMIUM_FEATURES, markerCustom: { ...PREMIUM_FEATURES.markerCustom, shipped: true } };
    expect(splitPremiumFeatures(toggled).available.map((f) => f.key)).toContain("markerCustom");
  });
});

describe("無料で使えるものの約束", () => {
  it("記録・地図でたどる・年間ふり返り・JSON 書き出しを無料の側に出す（docs/ENTITLEMENTS.md）", () => {
    const joined = FREE_FOREVER_FEATURES.join("\n");
    for (const word of ["チェックイン", "地図で足あとをたどる", "年間ふり返り", "JSON"]) {
      expect(joined).toContain(word);
    }
  });

  it("無料の項目をプレミアムの特典名に重ねない", () => {
    const premiumLabels = Object.values(PREMIUM_FEATURES).map((f) => f.label);
    for (const label of FREE_FOREVER_FEATURES) expect(premiumLabels).not.toContain(label);
  });
});

describe("プレミアム画面の文言", () => {
  const src = read("app/premium.tsx");

  it("買えないのに「アプリから購入して」と案内しない（販売の印が立つまでは受付前の案内）", () => {
    expect(src).not.toMatch(/ウェブからのお申し込みは承っておりません/);
    const launched = src.indexOf("{iapLaunched");
    const appText = src.indexOf("アプリからお願いします");
    const notYet = src.indexOf("お申し込みの受付は、まだ始まっていません。");
    expect(launched).toBeGreaterThan(0);
    expect(appText).toBeGreaterThan(launched);
    expect(notYet).toBeGreaterThan(appText);
  });

  it("Web ではログインの有無にかかわらず申し込みの案内を出す（ゲストに申し込めないログイン導線を出さない）", () => {
    const web = src.indexOf('{Platform.OS === "web" ? (');
    const login = src.indexOf("openLoginGuide()");
    expect(web).toBeGreaterThan(0);
    expect(login).toBeGreaterThan(web);
    expect(src).toContain("お申し込みの受付は、まだ始まっていません。");
  });

  it("特典は分けた表から出す（全部を一列に並べて準備中を混ぜない）", () => {
    expect(src).toContain("splitPremiumFeatures()");
    expect(src).toContain("プレミアムでいま使えること");
    expect(src).toContain("FREE_FOREVER_FEATURES");
  });
});
