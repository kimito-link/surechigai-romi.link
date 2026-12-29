import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolvePostAuthPath, resolvePostAuthUrl } from "../apps/web/lib/post-auth-redirect";

// Issue #289: Web でログインした後、来た画面（当日ページ /e/番号 など）へ戻す。
describe("resolvePostAuthPath", () => {
  it("同じオリジンのパスはそのまま戻り先にする（クエリ・ハッシュも残す）", () => {
    expect(resolvePostAuthPath("/e/12", "/")).toBe("/e/12");
    expect(resolvePostAuthPath("/u/abc?tab=map#top", "/")).toBe("/u/abc?tab=map#top");
  });

  it("無い・空・配列は扱える", () => {
    expect(resolvePostAuthPath(undefined, "/")).toBe("/");
    expect(resolvePostAuthPath(null, "/")).toBe("/");
    expect(resolvePostAuthPath("", "/")).toBe("/");
    expect(resolvePostAuthPath(["/e/3", "/e/4"], "/")).toBe("/e/3");
  });

  it("ほかのサイトへ飛ばす形は着地先に落とす", () => {
    for (const bad of [
      "https://evil.example/",
      "//evil.example/",
      "/\\evil.example",
      "javascript:alert(1)",
      "e/12",
      "/e/1\n2",
      "/\t/evil.example",
      "/\n/evil.example",
      "\t//evil.example",
      "%2F%2Fevil.example",
      "%2fe%2f12",
      "JavaScript:alert(1)",
      "/\\/evil.example",
    ]) {
      expect(resolvePostAuthPath(bad, "/")).toBe("/");
    }
  });

  it("エンコード済みの値は、同じオリジンのパスのまま扱う（ほかのオリジンにはならない）", () => {
    expect(resolvePostAuthPath("/%2F%2Fevil.example", "/")).toBe("/%2F%2Fevil.example");
    expect(resolvePostAuthPath("/%5C%5Cevil.example", "/")).toBe("/%5C%5Cevil.example");
    expect(resolvePostAuthPath("/e/%E5%BD%93%E6%97%A5", "/")).toBe("/e/%E5%BD%93%E6%97%A5");
    // /sign-in のエンコード違いもループ扱い
    expect(resolvePostAuthPath("/sign-in/../sign-in", "/")).toBe("/");
  });

  it("ブラウザ用は、いまのオリジンから始まる URL にして返す", () => {
    const o = "https://surechigai.kimito.link";
    expect(resolvePostAuthUrl("/e/12?x=1#a", "/", o)).toBe(`${o}/e/12?x=1#a`);
    for (const bad of ["//evil.example", "/\\evil.example", "javascript:alert(1)", "/\t/evil.example", "https://evil.example/"]) {
      expect(new URL(resolvePostAuthUrl(bad, "/", o)).origin).toBe(o);
      expect(resolvePostAuthUrl(bad, "/", o)).toBe(`${o}/`);
    }
    expect(resolvePostAuthUrl(null, "/", o)).toBe(`${o}/`);
  });

  it("ログイン画面へ戻すとループするので着地先に落とす", () => {
    expect(resolvePostAuthPath("/sign-in", "/")).toBe("/");
    expect(resolvePostAuthPath("/sign-in/sso-callback?x=1", "/")).toBe("/");
    expect(resolvePostAuthPath("/Sign-Up/", "/")).toBe("/");
    // 似た名前の別ページは通す
    expect(resolvePostAuthPath("/sign-installer", "/")).toBe("/sign-installer");
  });
});

describe("/sign-in の <SignIn> が戻り先を force で受け取る", () => {
  const page = readFileSync(
    join(__dirname, "../apps/web/app/(auth)/sign-in/[[...sign-in]]/page.tsx"),
    "utf8",
  );

  it("通常・SSO コールバックの両方の <SignIn> に forceRedirectUrl と signUpForceRedirectUrl を渡す", () => {
    // コメント行（「 * 」「//」で始まる行）の <SignIn> は数えない。本物は行頭が空白だけ。
    const signIns = page
      .split("<SignIn")
      .slice(1)
      .filter((_, i, arr) => {
        const before = page.split("<SignIn")[i];
        const lineStart = before.slice(before.lastIndexOf("\n") + 1);
        return arr && /^\s*(return\s*\(?\s*)?$/.test(lineStart);
      })
      .map((rest) => rest.slice(0, rest.indexOf("/>\n")));
    expect(signIns.length).toBe(2);
    for (const tag of signIns) {
      expect(tag).toContain("forceRedirectUrl={returnTo}");
      expect(tag).toContain("signUpForceRedirectUrl={returnTo}");
    }
    expect(page).toContain("resolvePostAuthPath(");
    expect(page).toContain(".redirect_url");
  });

  it("ログイン済みの auto=x 戻しも redirect_url を見る", () => {
    const auto = readFileSync(join(__dirname, "../apps/web/components/AutoAdvanceToX.tsx"), "utf8");
    expect(auto).toMatch(/resolvePostAuthUrl\(\s*new URL\(window\.location\.href\)\.searchParams\.get\("redirect_url"\)/);
  });
});
