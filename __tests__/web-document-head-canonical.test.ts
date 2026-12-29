/**
 * 代表URL（canonical / og:url）は画面ごとに今のパスから作る（2026-12-05 SEO）。
 * 以前は app/+html.tsx が全ページに canonical=「/」を焼き、サイトマップのページが全部トップの複製扱いだった。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalUrlFor, PAGE_TITLES } from "@/lib/seo-canonical";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("canonicalUrlFor", () => {
  it("トップは末尾 / 付き、ほかは末尾 / なし・クエリなし", () => {
    expect(canonicalUrlFor("/")).toBe("https://surechigai.kimito.link/");
    expect(canonicalUrlFor(null)).toBe("https://surechigai.kimito.link/");
    expect(canonicalUrlFor("/support")).toBe("https://surechigai.kimito.link/support");
    expect(canonicalUrlFor("/privacy/")).toBe("https://surechigai.kimito.link/privacy");
    expect(canonicalUrlFor("/zukan?x=1#a")).toBe("https://surechigai.kimito.link/zukan");
  });

  it("★毒: 書き出し時だけの名前（[id]・+not-found）には付けない", () => {
    expect(canonicalUrlFor("/u/[slug]")).toBeNull();
    expect(canonicalUrlFor("/+not-found")).toBeNull();
  });

  it("★毒: +html.tsx は全ページ共通の canonical / og:url を焼かない", () => {
    const html = read("app/+html.tsx");
    expect(html).not.toMatch(/rel="canonical"/);
    expect(html).not.toMatch(/property="og:url"/);
  });

  it("サイトマップのページは、vercel.json で自分の HTML に届く（受け皿の index.html に落ちない）", () => {
    const vercel = JSON.parse(read("vercel.json")) as { rewrites: { source: string; destination: string }[] };
    const sitemap = read("public/sitemap.xml");
    const paths = [...sitemap.matchAll(/<loc>https:\/\/surechigai\.kimito\.link([^<]*)<\/loc>/g)].map((m) => m[1]);
    const catchAll = vercel.rewrites.findIndex((r) => r.destination === "/index.html");
    for (const p of paths) {
      if (p === "/" || p.startsWith("/lp/")) continue; // トップと静的 LP はファイルがそのまま返る
      const i = vercel.rewrites.findIndex((r) => r.source === p && r.destination === `${p}.html`);
      expect(i, `${p} の rewrite`).toBeGreaterThanOrEqual(0);
      expect(i, `${p} は受け皿より前`).toBeLessThan(catchAll);
    }
  });

  it("自分の <Head> を持たない公開ページにページ名がある", () => {
    for (const p of ["/", "/zukan", "/install-instructions", "/special-thanks"]) {
      expect(PAGE_TITLES[p]).toMatch(/君斗りんくのすれ違ひ通信/);
    }
  });

  it("規約とプライバシーのページ名が書き出し HTML に入る（画面の Head は SDK 58 で HTML に残らない）", () => {
    expect(PAGE_TITLES["/terms"]).toBe("利用規約｜君斗りんくのすれ違ひ通信");
    expect(PAGE_TITLES["/privacy"]).toBe("プライバシーポリシー｜君斗りんくのすれ違ひ通信");
  });

  it("末尾スラッシュも受け皿の index.html に落ちない", () => {
    const vercel = JSON.parse(read("vercel.json")) as { rewrites: { source: string; destination: string }[] };
    const catchAll = vercel.rewrites.findIndex((r) => r.destination === "/index.html");
    for (const p of ["/terms/", "/privacy/", "/support/", "/deletion/"]) {
      const bare = p.replace(/\/$/, "");
      const i = vercel.rewrites.findIndex((r) => r.source === p && r.destination === `${bare}.html`);
      expect(i, `${p} の rewrite`).toBeGreaterThanOrEqual(0);
      expect(i, `${p} は受け皿より前`).toBeLessThan(catchAll);
    }
  });
});
