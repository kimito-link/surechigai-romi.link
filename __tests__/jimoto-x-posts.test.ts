import { describe, expect, it } from "vitest";
import * as jimoto from "@/lib/jimoto/x-posts";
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
  it("下書きは種類と地名と、自宅以外での受け渡しを含む", () => {
    const t = jimotoPostText("give", "町田市");
    expect(t).toContain("【ゆずります】町田市のあたり");
    expect(t).toContain("自宅以外");
    expect(jimotoPostText("want", "大町市")).toContain("【さがしてます】大町市のあたり");
    expect(jimotoPostText("help", null)).toContain("【手伝って】このあたり");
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
  it("投稿に添える URL は持たない（説明ページの見本地図で誤解させない）", () => {
    expect("JIMOTO_SHARE_URL" in jimoto).toBe(false);
    expect(jimotoPostText("give", "大町市")).not.toMatch(/https?:\/\//);
  });
});
