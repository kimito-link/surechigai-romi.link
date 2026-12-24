import { describe, expect, it } from "vitest";
import { kimitoProfileButtonHref, kimitoProfileHref, kimitoPersonHref, personTarget } from "../lib/x/person-link";
import { isKimitoPagePublic, lookupKimitoPublicPages } from "../server/kimito-public-page";

// 人を押したときの行き先（2026-12-24 りんく「全部その固有のプロフィールページを用意しておいて、
// その後に、そこから kimito.link に飛べるように」）。すれ違ひの人のページ → kimito.link → X。
describe("personTarget（人を押したときの行き先）", () => {
  it("kimito.link の公開ページがあっても、まずすれ違ひの人のページ /u/<slug>", () => {
    expect(personTarget({ kimitoProfileUrl: "https://kimito.link/yukkurilink/", shareSlug: "YutsbacFpeJ4" })).toEqual({
      kind: "in-app",
      path: "/u/YutsbacFpeJ4",
      slug: "YutsbacFpeJ4",
    });
  });
  it("すれ違ひのページが無い人は kimito.link（公開ページ、無ければ /x-user/）", () => {
    expect(personTarget({ kimitoProfileUrl: "https://kimito.link/yukkurilink/" })).toEqual({
      kind: "kimito",
      href: "https://kimito.link/yukkurilink/",
    });
    expect(personTarget({ handle: "YukkuriKonta" })).toEqual({
      kind: "kimito",
      href: "https://kimito.link/x-user/yukkurikonta/",
    });
  });
  it("足あとのページの「kimito.link のプロフィール」は @ID が分かる人全員に出る", () => {
    expect(kimitoProfileButtonHref({ kimitoProfileUrl: "https://kimito.link/a/", handle: "a" })).toBe("https://kimito.link/a/");
    expect(kimitoProfileButtonHref({ kimitoProfileUrl: null, handle: "@Abc" })).toBe("https://kimito.link/x-user/abc/");
    expect(kimitoProfileButtonHref({ handle: null })).toBeNull();
    expect(kimitoPersonHref("../evil")).toBeNull();
  });
  it("公開ページが無くてもアプリ内のプロフィール /u/<slug>", () => {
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
