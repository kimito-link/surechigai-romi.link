import { describe, expect, it } from "vitest";
import { kimitoProfileHref, personTarget } from "../lib/x/person-link";
import { isKimitoPagePublic, lookupKimitoPublicPages } from "../server/kimito-public-page";

// 人を押したときの行き先（2026-12-23 11:07 りんく「押すと、その人の kimito.link のプロフィールページを開く。
// いきなり X へは飛ばさない。公開ページがまだ無い人は、アプリの中のプロフィール画面を出す」）。
describe("personTarget（人を押したときの行き先）", () => {
  it("kimito.link の公開ページがあればそこ（X ではない）", () => {
    expect(personTarget({ kimitoProfileUrl: "https://kimito.link/yukkurilink/", shareSlug: "YutsbacFpeJ4" })).toEqual({
      kind: "kimito",
      href: "https://kimito.link/yukkurilink/",
    });
  });
  it("公開ページが無ければアプリ内のプロフィール /u/<slug>", () => {
    expect(personTarget({ kimitoProfileUrl: null, shareSlug: "YutsbacFpeJ4" })).toEqual({
      kind: "in-app",
      path: "/u/YutsbacFpeJ4",
      slug: "YutsbacFpeJ4",
    });
  });
  it("ゲスト・退会、どちらも無い人、形の正しくない URL は押せない", () => {
    expect(personTarget({ kimitoProfileUrl: "https://kimito.link/a/", shareSlug: "abc", unavailable: true })).toEqual({ kind: "none" });
    expect(personTarget({})).toEqual({ kind: "none" });
    expect(personTarget({ kimitoProfileUrl: "https://x.com/evil" })).toEqual({ kind: "none" });
    expect(personTarget({ shareSlug: "../evil" })).toEqual({ kind: "none" });
  });
  it("kimito.link の URL は @ を外し、正しくない名前は作らない", () => {
    expect(kimitoProfileHref("@yukkurikonta")).toBe("https://kimito.link/yukkurikonta/");
    expect(kimitoProfileHref("クリエイター応援 君斗りんく")).toBeNull();
  });
});

describe("kimito.link 公開ページの有無（kimito.link 本体と同じ決まり）", () => {
  it("publicPageSettings.visibility が private のときだけ非公開", () => {
    expect(isKimitoPagePublic({})).toBe(true);
    expect(isKimitoPagePublic({ publicPageSettings: { visibility: "public" } })).toBe(true);
    expect(isKimitoPagePublic({ publicPageSettings: { visibility: "private" } })).toBe(false);
  });
  it("Clerk の鍵が無いときは聞かずに「無い」（押すとアプリ内プロフィールへ）", async () => {
    const prev = process.env.CLERK_SECRET_KEY;
    delete process.env.CLERK_SECRET_KEY;
    const m = await lookupKimitoPublicPages(["yukkurilink", "@YukkuriKonta", "不正な名前"]);
    expect([...m.entries()]).toEqual([
      ["yukkurilink", null],
      ["yukkurikonta", null],
    ]);
    if (prev !== undefined) process.env.CLERK_SECRET_KEY = prev;
  });
});
