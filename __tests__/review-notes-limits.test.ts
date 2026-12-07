/**
 * 審査メモ（store-assets/appstore/review-notes-en.txt）を ASC の上限内に保つ。
 *
 * ★2026-12-07: PR #190 で1段落足したら 4,288 文字になり、提出後の asc-review-attachment が
 *   「上限 4000」で落ちた（マージ後に気づいた）。scripts/asc-review-attachment.mjs と同じ条件を
 *   PR の段階で見る。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const text = readFileSync(resolve(__dirname, "..", "store-assets/appstore/review-notes-en.txt"), "utf8").trim();

describe("審査メモ", () => {
  it("4,000 文字以内（ASC の上限）", () => {
    expect(text.length).toBeLessThanOrEqual(4000);
  });
  it("iOS の審査メモに Android・Google Play の語を入れない", () => {
    for (const w of ["Android", "Google Play", "Play Store", "Play Console"]) {
      expect(text, w).not.toContain(w);
    }
  });
});
