import { describe, expect, it } from "vitest";
import { JIMOTO_HASHTAG, JIMOTO_NOTICE, jimotoArea, jimotoPostText, jimotoSearchUrl } from "@/lib/jimoto/x-posts";

describe("jimoto x posts", () => {
  it("地名は市区町村名をそのまま使う（「町」「市」で切らない）", () => {
    expect(jimotoArea("大町市")).toBe("大町市");
    expect(jimotoArea("町田市")).toBe("町田市");
    expect(jimotoArea("渋谷区")).toBe("渋谷区");
    expect(jimotoArea(" 札幌市 ")).toBe("札幌市");
    expect(jimotoArea(null)).toBeNull();
    expect(jimotoArea(undefined)).toBeNull();
    expect(jimotoArea("  ")).toBeNull();
  });
  it("下書きは種類と市区町村名と、チェックインした場所をぼかさず含む", () => {
    const t = jimotoPostText("give", "町田市", "町田駅前のカフェ");
    expect(t).toContain("【ゆずります】町田市");
    expect(t).toContain("場所：町田駅前のカフェのあたり");
    expect(jimotoPostText("want", "大町市")).toContain("【さがしてます】大町市");
    expect(jimotoPostText("help", null)).toContain("【手伝って】");
    expect(jimotoPostText("give", "大町市", null)).not.toContain("場所：");
  });
  it("下書きの最後はトラブル防止の一行。手伝っては報酬つきの依頼をしない案内つき", () => {
    for (const kind of ["give", "want", "help"] as const) {
      const t = jimotoPostText(kind, "大町市");
      expect(t.trimEnd().endsWith(JIMOTO_NOTICE)).toBe(true);
      expect(t).toContain("お金・報酬のやりとり、売買の仲介はしません");
    }
    expect(jimotoPostText("help", "大町市")).toContain("報酬つきの依頼はしないでね");
    expect(jimotoPostText("give", "大町市")).not.toContain("報酬つきの依頼はしないでね");
  });
  it("検索はハッシュタグと同じ地名で新しい順", () => {
    const u = jimotoSearchUrl("町田市");
    expect(decodeURIComponent(u)).toContain(`#${JIMOTO_HASHTAG} 町田市`);
    expect(u).toContain("f=live");
    expect(decodeURIComponent(jimotoSearchUrl(null))).toContain(`q=#${JIMOTO_HASHTAG}&`);
  });
});

describe("jimoto share url", () => {
  it("本文に URL は入れない（地図リンクは shareToTwitter の url で付ける）", () => {
    expect(jimotoPostText("give", "大町市", "大町駅")).not.toMatch(/https?:\/\//);
  });
});
