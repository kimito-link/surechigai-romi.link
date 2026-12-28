/**
 * login() が閉じた・失敗したときに outcome を返し、ネイティブでは Alert で行き止まりにしないこと。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function read(rel: string) {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("ログイン立て直しの配線", () => {
  it("bridge は cancelled / not-ready / error を返し、ネイティブで Alert.alert しない", () => {
    const src = read("components/providers/clerk-auth-bridge.tsx");
    expect(src).toContain('return "cancelled"');
    expect(src).toContain('return "not-ready"');
    expect(src).toContain('return "error"');
    expect(src).toContain('return "signed-in"');
    // ネイティブ経路で Alert を出すと案内パネルと二重になる
    expect(src).not.toMatch(/Alert\.alert\(/);
  });

  it("ネイティブのログイン画面は案内パネルを出し、既存の login だけを呼ぶ", () => {
    const signIn = read("components/organisms/clerk-sign-in.tsx");
    expect(signIn).toContain("LoginRecoverPanel");
    // 結果の振り分けは画面の外（lib/auth/login-attempt.ts）に1つだけ持つ（#329: 準備中の画面と共有）
    expect(signIn).toContain("startLoginAttempt");
    expect(read("lib/auth/login-attempt.ts")).toContain('outcome === "cancelled"');
    expect(signIn).toContain("onOpenDemo");
    expect(signIn).not.toContain("ReviewDemo");
  });

  it("デモ入口は sign-in から onOpenDemo で開く", () => {
    const page = read("app/sign-in.tsx");
    expect(page).toContain("onOpenDemo=");
    expect(page).toContain("openRequest={demoOpenRequest}");
    expect(page).toContain("<ReviewDemoLogin");
  });
});
