/**
 * React Native 0.88（Expo SDK 58）で本体から消えた API を使わせない（2026-12-21）。
 *
 * - `StyleSheet.absoluteFillObject`: `...StyleSheet.absoluteFillObject` は `...undefined` になるだけで例外が出ない。
 *   Web（react-native-web）には残っているので Web の画面確認でも見つからず、ネイティブだけ重ね表示が崩れる。
 *   代わりに lib/absolute-fill.ts の ABSOLUTE_FILL を使う。
 * - `InteractionManager`: ネイティブでは undefined になり、呼んだ所で例外になる（Web には残る）。
 *   代わりに lib/schedule-after-idle.ts の scheduleAfterIdle を使う。
 * 動員ちゃれんじ #147 と同じ守り方。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const DIRS = ["app", "components", "features", "hooks", "lib", "modules", "shared"];

function collect(dir: string, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) collect(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
}

const files: string[] = [];
for (const d of DIRS) collect(join(ROOT, d), files);

// 説明のコメント行は数えない。コードの行だけを見る
const codeHits = (re: RegExp) =>
  files
    .filter((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .some((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && re.test(line)),
    )
    .map((f) => f.slice(ROOT.length + 1));

describe("React Native 0.88 で消えた API を使っていない", () => {
  it("読むファイルが十分にある（見る場所を間違えていない）", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("StyleSheet.absoluteFillObject が残っていない", () => {
    expect(codeHits(/StyleSheet\.absoluteFillObject/)).toEqual([]);
  });

  it("InteractionManager が残っていない", () => {
    expect(codeHits(/\bInteractionManager\b/)).toEqual([]);
  });
});
