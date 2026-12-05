import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FUNNEL_ENTRIES } from "../modules/encounter/core/funnel";

/**
 * アプリ説明ページ（public/lp/simple/）の流入元許可語が、
 * サーバー側の FUNNEL_ENTRIES（from_ 付き）とずれていないかを確かめる。
 * ずれると、配った URL の ?from= がサーバーで弾かれて数えられない。
 */
describe("public/lp/simple の流入元許可語", () => {
  const html = readFileSync(join(__dirname, "..", "public", "lp", "simple", "index.html"), "utf8");
  const match = /var ok=\{([^}]*)\}/.exec(html);
  const words = (match?.[1] ?? "")
    .split(",")
    .map((pair) => pair.split(":")[0]?.trim() ?? "")
    .filter((w) => w.length > 0);

  it("HTML から許可語を取り出せる", () => {
    expect(match).not.toBeNull();
    expect(words.length).toBeGreaterThan(0);
  });

  it("許可語はすべて FUNNEL_ENTRIES に from_ 付きで含まれる", () => {
    const entries: readonly string[] = FUNNEL_ENTRIES;
    for (const w of words) {
      expect(entries).toContain(`from_${w}`);
    }
  });
});

describe("LP の LINE 内ブラウザ対策と世界観版の計測（2026-12-05）", () => {
  const simple = readFileSync(join(__dirname, "..", "public", "lp", "simple", "index.html"), "utf8");
  const world = readFileSync(join(__dirname, "..", "public", "lp", "index.html"), "utf8");

  it("LINE 内ブラウザではログインへのボタンに openExternalBrowser=1 を付ける（説明版・世界観版）", () => {
    for (const html of [simple, world]) {
      expect(html).toContain("openExternalBrowser=1");
      expect(html).toMatch(/\\bLine\\\//);
    }
  });

  it("世界観版は lpw_view / lpw_cta で数え、許可語は FUNNEL_ENTRIES と揃う", () => {
    expect(world).toContain('send("lpw_view")');
    expect(world).toContain('send("lpw_cta")');
    const match = /var ok=\{([^}]*)\}/.exec(world);
    expect(match).not.toBeNull();
    const entries: readonly string[] = FUNNEL_ENTRIES;
    for (const w of (match?.[1] ?? "").split(",").map((p) => p.split(":")[0]?.trim() ?? "").filter(Boolean)) {
      expect(entries).toContain(`from_${w}`);
    }
  });
});
