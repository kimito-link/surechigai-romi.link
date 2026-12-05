import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// playwright と @playwright/test は、ブラウザーの版を1つずつ持っている。
// workflow は `pnpm exec playwright install`（playwright のほう）でブラウザーを入れ、
// スクショ・E2E のスクリプトは @playwright/test から chromium を読む。
// 2つの版がずれると「Executable doesn't exist at .../chromium_headless_shell-<番号>」で起動できない。
// 2026-11（#131）と 2026-12-05（Dependabot #138 のあと iOS 提出のスクショ）の2回、これで落ちた。
const root = join(__dirname, "..");

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function lockedVersion(lock: string, name: string): string | null {
  const importers = lock.slice(lock.indexOf("importers:"), lock.indexOf("\npackages:"));
  const key = name.startsWith("@") ? `'${name}'` : name;
  const m = importers.match(new RegExp(`\\n      ${escapeRegExp(key)}:\\n        specifier: [^\\n]+\\n        version: ([0-9.]+)`));
  return m ? m[1] : null;
}

describe("playwright の版", () => {
  it("playwright と @playwright/test が同じ版に解決される", () => {
    const lock = readFileSync(join(root, "pnpm-lock.yaml"), "utf8");
    const a = lockedVersion(lock, "playwright");
    const b = lockedVersion(lock, "@playwright/test");
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a).toBe(b);
  });

  it("workflow の playwright の container image は lock と同じ版", () => {
    const lock = readFileSync(join(root, "pnpm-lock.yaml"), "utf8");
    const v = lockedVersion(lock, "playwright");
    const dir = join(root, ".github", "workflows");
    const wrong: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!/\.ya?ml$/.test(f)) continue;
      for (const m of readFileSync(join(dir, f), "utf8").matchAll(/mcr\.microsoft\.com\/playwright:v([0-9.]+)/g)) {
        if (m[1] !== v) wrong.push(`${f}: v${m[1]}（lock は ${v}）`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
