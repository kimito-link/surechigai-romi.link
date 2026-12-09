/**
 * ★2026-12-10 iOS 1.0.2（build 570〜573）で、className の見た目がまるごと効かなくなっていた。
 *   マイページの中身が真っ白・ヘッダーが縦に崩れる・紺のボタンの背景が消えて白文字だけになる。
 *   原因: 依存の一括更新（#138）で nativewind だけ 4.2.7 に上がり、その中の
 *   react-native-css-interop 0.2.7 と、package.json で直に固定している 0.2.1 の
 *   2つが同時に入った（スタイルを登録する側と読む側が別の実体になる）。
 *   Web は別の仕組み（CSS）なので気づけず、審査で「読み込めない」「削除が見つからない」と却下された。
 * 2つ以上の版が入ったら、ここで落とす。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const lock = readFileSync(join(root, "pnpm-lock.yaml"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

describe("nativewind と react-native-css-interop は1つの版だけ", () => {
  it("lockfile に react-native-css-interop の版が1つしかない", () => {
    const versions = new Set(
      [...lock.matchAll(/^  react-native-css-interop@(\d+\.\d+\.\d+)/gm)].map((m) => m[1]),
    );
    expect([...versions]).toHaveLength(1);
  });

  it("nativewind が使う版と package.json で固定した版が同じ", () => {
    const direct = pkg.dependencies["react-native-css-interop"];
    const used = [...lock.matchAll(/^  nativewind@[^\n]+:\n(?: {4}[^\n]*\n)*? {6}react-native-css-interop: (\d+\.\d+\.\d+)/gm)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const v of used) expect(v).toBe(direct);
  });

  it("nativewind は版を固定する（^ で勝手に上がると、また2つ入る）", () => {
    expect(pkg.dependencies.nativewind).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
