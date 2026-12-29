/**
 * 2026-12-29 iOS 1.0.7 試用版の実機録画で見つけた2件の再発防止。
 * 1. チェックインの完了画面を、裏の読み直し（invalidate）の完了待ちで遅らせない。
 *    ヘッダーは記録済みに変わったのに、ボタンが「足あとを刻んでいます…」のまま数秒止まっていた。
 * 2. iOS のサインイン確認に「“app”が…」と出ないよう、CFBundleName をアプリの名前にする。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..");
const screen = readFileSync(resolve(root, "components/checkin/checkin-authenticated-screen.tsx"), "utf8");

describe("チェックインの完了を読み直しで待たせない", () => {
  it("保存のあと invalidate を await しない", () => {
    const start = screen.indexOf("const performCheckinSave = useCallback(");
    const end = screen.indexOf('setState("zero")', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const body = screen.slice(start, end);
    expect(body).not.toMatch(/await\s+Promise\.allSettled\(/);
    expect(body).not.toMatch(/await\s+utils\.[\w.]+\.invalidate\(/);
  });
});

describe("iOS のアプリ名（CFBundleName）", () => {
  it("app.config.ts の infoPlist に 15 文字以内の名前がある（\"app\" ではない）", () => {
    const cfg = readFileSync(resolve(root, "app.config.ts"), "utf8");
    const m = cfg.match(/CFBundleName:\s*"([^"]+)"/);
    expect(m).not.toBeNull();
    const name = m![1]!;
    expect(name).not.toBe("app");
    expect([...name].length).toBeLessThanOrEqual(15);
  });
});
