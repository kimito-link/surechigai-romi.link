import { describe, expect, it } from "vitest";
import { JIMOTO_HASHTAG, jimotoArea, jimotoPostText, jimotoSearchUrl } from "@/lib/jimoto/x-posts";

describe("jimoto x posts", () => {
  it("地名は市区町村までにそろえる", () => {
    expect(jimotoArea("渋谷区道玄坂二丁目")).toBe("渋谷区");
    expect(jimotoArea("札幌市中央区大通西一丁目")).toBe("札幌市");
    expect(jimotoArea("東京都")).toBe("東京都");
    expect(jimotoArea(null)).toBeNull();
    expect(jimotoArea("  ")).toBeNull();
  });
  it("下書きは種類と地名と、自宅以外での受け渡しを含む", () => {
    const t = jimotoPostText("give", "渋谷区道玄坂二丁目");
    expect(t).toContain("【ゆずります】渋谷区のあたり");
    expect(t).toContain("自宅以外");
    expect(jimotoPostText("help", null)).toContain("【手伝って】このあたり");
  });
  it("検索はハッシュタグと同じ地名で新しい順", () => {
    const u = jimotoSearchUrl("渋谷区道玄坂二丁目");
    expect(decodeURIComponent(u)).toContain(`#${JIMOTO_HASHTAG} 渋谷区`);
    expect(u).toContain("f=live");
  });
});

describe("jimoto share url", () => {
  it("座標を含まず、説明ページの流入元つき", async () => {
    const { JIMOTO_SHARE_URL } = await import("@/lib/jimoto/x-posts");
    expect(JIMOTO_SHARE_URL).toContain("from=x");
    expect(JIMOTO_SHARE_URL).not.toMatch(/lat|lng|maps/);
  });
});
