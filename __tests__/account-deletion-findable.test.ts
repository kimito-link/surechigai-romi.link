/**
 * アカウント削除の入口を、マイページのすぐ見える場所に置き、日本語の入力を求めない。
 *
 * ★2026-12-09: iOS 1.0.2(build 572) が 5.1.1(v)「アプリ内にアカウント削除の導線が無い」で却下。
 *   実際にはマイページ最下部（ログアウトの下）にあったが、米国の審査員は見つけられず、
 *   確認に「削除する」と日本語で入力する必要もあった。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

describe("アカウント削除の入口", () => {
  it("マイページの「アカウント」欄（折りたたみの外・設定より上）にある", () => {
    const src = read("components/mypage/mypage-screen-view.tsx");
    const account = src.indexOf('testID="mypage-account-section"');
    const settings = src.indexOf("{/* 設定（折りたたみ） */}");
    expect(account).toBeGreaterThan(0);
    expect(account).toBeLessThan(settings);
    expect(src.match(/<DeleteAccountControl /g)?.length).toBe(1);
  });

  it("英語でも読めて、確認は文字入力ではなくチェック", () => {
    const src = read("components/mypage/delete-account-control.tsx");
    expect(src).toMatch(/Delete account/);
    expect(src).not.toMatch(/TextInput/);
    expect(src).toMatch(/accessibilityRole="checkbox"/);
  });

  it("審査メモにアカウント削除の手順がある", () => {
    const notes = read("store-assets/appstore/review-notes-en.txt");
    expect(notes).toMatch(/ACCOUNT DELETION/);
    expect(notes).toMatch(/Delete account/);
  });
});
