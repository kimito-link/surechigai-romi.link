import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readKimitoFollowers } from "../lib/kimito-followers";

/**
 * ログイン中の人の X のフォロワー数は、本家 kimito.link が共通アカウントに残した値から出す。
 * - 読み方（lib/kimito-followers.ts）は本家 shared/kimito-hub/ の写し。細かい決まりは本家のテストが見張る。
 * - ここでは「ヘッダー・マイページに渡る user が、その値を最初に読む」ことを見張る。
 *   外すと、共通アカウントでログインした人のフォロワー数が出なくなる。
 */
const NOW = new Date("2026-12-20T12:00:00+09:00");

describe("共通アカウントのフォロワー数", () => {
  it("本家が残した数を読む", () => {
    expect(
      readKimitoFollowers({ followersBaseline: 12345, followersBaselineDate: "2026-12-20" }, NOW),
    ).toEqual({ count: 12345, dateKey: "2026-12-20" });
  });

  it("値が無い・古すぎるときは出さない（0 と見せない）", () => {
    expect(readKimitoFollowers({}, NOW)).toBeNull();
    expect(readKimitoFollowers({ followersBaseline: 5 }, NOW)).toBeNull();
    expect(
      readKimitoFollowers({ followersBaseline: 5, followersBaselineDate: "2026-10-01" }, NOW),
    ).toBeNull();
  });

  it("ログインの橋渡しは、共通アカウントの値を最初に読む", () => {
    const src = readFileSync(
      resolve(process.cwd(), "components/providers/clerk-auth-bridge.tsx"),
      "utf8",
    );
    expect(src).toMatch(
      /const followersCount = firstNumber\(\s*readKimitoFollowers\(publicMetadata\)\?\.count,/,
    );
  });

  it("ここから X を読み直さない", () => {
    const src = readFileSync(resolve(process.cwd(), "lib/kimito-followers.ts"), "utf8");
    expect(src).not.toMatch(/fetch\(|api\.x\.com|api\.twitter\.com/);
  });
});
