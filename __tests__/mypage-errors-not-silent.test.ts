// マイページのブロック解除・一時停止・再開の失敗を黙らない（2026-12-23）。
// 以前は onError が無く、失敗しても何も出なかった。Alert.alert は Web では何も出さないので showAlert を使う。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync("components/mypage/mypage-authenticated-screen.tsx", "utf8");

describe("マイページの失敗の知らせ", () => {
  it("ブロック解除・一時停止・再開は失敗を知らせる", () => {
    expect(src).toMatch(/unblockMutation\.mutate\([\s\S]{0,300}onError: \(\) => showAlert\("エラー", "ブロックの解除に失敗しました/);
    expect(src).toMatch(/pauseLocationMutation\.mutate\([\s\S]{0,200}onError: \(\) => showAlert\("エラー", "一時停止に失敗しました/);
    expect(src).toMatch(/resumeLocationMutation\.mutate\(undefined, \{[\s\S]{0,200}onError: \(\) => showAlert\("エラー", "再開に失敗しました/);
  });

  it("エラーの知らせに Web で何も出ない Alert.alert を使わない", () => {
    expect(src).not.toMatch(/Alert\.alert\("エラー"/);
  });
});
