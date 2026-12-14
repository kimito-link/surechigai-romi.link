/**
 * 戻す入口の予行演習(rollback-rehearsal.yml)が、本番のデプロイ(deploy-vercel.yml)と同じ「追従先を決める」段を使っているか。
 * 違う段で予行演習しても、本番で戻せるかは分からない。
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const STEP = "追従先を決める（普段は main・戻すときだけ known-good のタグ）";

function stepBlock(path: string): string {
  const lines = readFileSync(path, "utf8").split("\n");
  const start = lines.findIndex((l) => l.includes(`- name: ${STEP}`));
  if (start < 0) return "";
  const indent = lines[start].indexOf("-");
  const out = [lines[start].trim()];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() && line.indexOf(line.trim()) <= indent) break;
    out.push(line.trimEnd());
  }
  return out.join("\n").trim();
}

describe("戻す入口の予行演習", () => {
  it("本番のデプロイと同じ段の中身", () => {
    const prod = stepBlock(".github/workflows/deploy-vercel.yml");
    expect(prod).toContain("follow-target.mjs --resolve");
    expect(stepBlock(".github/workflows/rollback-rehearsal.yml")).toBe(prod);
  });
  it("本番には出さない（--prod を使わない・Cloudflare に触れない）", () => {
    const text = readFileSync(".github/workflows/rollback-rehearsal.yml", "utf8").split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
    expect(text).not.toMatch(/--prod\b/);
    expect(text).not.toMatch(/cloudflare/i);
    expect(text).not.toMatch(/environment=production/);
  });
});
