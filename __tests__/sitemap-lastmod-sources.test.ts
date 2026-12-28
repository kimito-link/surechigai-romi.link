// sitemap の lastmod を「中身が変わった日」にする配線の見張り（Issue web-ios-android#574）。
// 以前はビルド日を全ページに入れていたので、デプロイした週は IndexNow が全ページを送っていた。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("sitemap の更新日", () => {
  it("sitemap の全ページが sitemap-sources.json にあり、元ファイルもある", () => {
    const out = execFileSync(
      "node",
      ["scripts/sitemap-lastmod.mjs", "--sources", "sitemap-sources.json", "--check-map", "public/sitemap.xml"],
      { encoding: "utf8" },
    );
    expect(out).toMatch(/ページとも対応表にあり/);
  });

  it("ビルドは対応表を渡して git の日付を入れる（ビルド日にしない）", () => {
    expect(read("scripts/vercel-build.sh")).toMatch(
      /node scripts\/sitemap-lastmod\.mjs --sources sitemap-sources\.json dist\/sitemap\.xml/,
    );
  });

  it("vercel build を走らせる workflow は git の履歴をすべて取る（浅いと止まる）", () => {
    for (const wf of [".github/workflows/deploy-vercel.yml", ".github/workflows/rollback-rehearsal.yml"]) {
      const y = read(wf);
      expect(y, wf).toMatch(/fetch-depth: 0/);
      expect(y, wf).not.toMatch(/git fetch[^\n]*--depth/);
    }
  });
});
