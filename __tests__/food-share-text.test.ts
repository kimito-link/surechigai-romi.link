import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" }, Share: { share: vi.fn() }, Linking: { openURL: vi.fn(), canOpenURL: vi.fn() } }));
vi.mock("expo-haptics", () => ({ impactAsync: vi.fn(), ImpactFeedbackStyle: { Light: "light" } }));
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn() }));

const { buildFoodShareText, buildMyLocationShareText, FOOD_HASHTAG } = await import("@/lib/share");

describe("buildFoodShareText（おいしいもの食べたシェア）", () => {
  it("正確な地名をそのまま入れ、店名を書き足せる形で止める", () => {
    const { text } = buildFoodShareText("渋谷区道玄坂2丁目");
    expect(text).toContain("渋谷区道玄坂2丁目でおいしいもの食べたよ");
    expect(text.endsWith("お店：")).toBe(true);
  });

  it("地名が無くても文が成り立つ", () => {
    expect(buildFoodShareText(undefined).text.startsWith("ここで")).toBe(true);
  });

  it("グルメのハッシュタグとアプリ名タグをつける", () => {
    expect(buildFoodShareText("茅野市").hashtags).toEqual([FOOD_HASHTAG, "君斗りんくのすれ違ひ通信"]);
  });

  it("いつもの「〇〇にいるよ」の本文は変えない", () => {
    expect(buildMyLocationShareText("茅野市").text).toBe("茅野市にいるよ。キミの現在地を刻む。");
  });
});
