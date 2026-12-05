import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// workflow が `--project=<名前>` で呼ぶ Playwright のプロジェクトが、
// playwright.config.ts に実在するかを見る。
// 2026-12-05: #74 で events-host-smoke を設定から外したのに e2e-smoke.yml に名前が残り、
// 本番の E2E が「Project(s) not found」で毎回赤になっていた。
const root = join(__dirname, "..");
const workflowsDir = join(root, ".github", "workflows");

function configuredProjects(): Set<string> {
  const src = readFileSync(join(root, "playwright.config.ts"), "utf8");
  return new Set([...src.matchAll(/\bname:\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1]));
}

function referencedProjects(): { file: string; name: string }[] {
  const out: { file: string; name: string }[] = [];
  for (const file of readdirSync(workflowsDir)) {
    if (!/\.ya?ml$/.test(file)) continue;
    const src = readFileSync(join(workflowsDir, file), "utf8");
    for (const line of src.split("\n")) {
      if (/^\s*#/.test(line)) continue;
      for (const m of line.matchAll(/--project[= ]([\w.-]+)/g)) out.push({ file, name: m[1] });
    }
  }
  return out;
}

describe("workflow の Playwright プロジェクト名", () => {
  it("workflow が呼ぶプロジェクトは playwright.config.ts にある", () => {
    const known = configuredProjects();
    const refs = referencedProjects();
    expect(refs.length).toBeGreaterThan(0);
    const missing = refs.filter((r) => !known.has(r.name)).map((r) => `${r.file}: ${r.name}`);
    expect(missing).toEqual([]);
  });
});
