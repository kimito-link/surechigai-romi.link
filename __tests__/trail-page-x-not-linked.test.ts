import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// 足あとのページ（/u/<slug>）の人の行も、一覧（PersonIdentity）と同じ出し分けにする（2026-12-25 りんくさん指摘）。
// @ID が無い人も「X 未連携／X アカウント不明」＋「フォロワー未取得」を並べ、数や @ID は作らない。
describe("/u の人の行", () => {
  const page = readFileSync("app/u/[slug].tsx", "utf8");
  const queries = readFileSync("modules/encounter/db/queries.ts", "utf8");

  it("@ID が無い人にも X の状態とフォロワー未取得を並べる", () => {
    expect(page).toMatch(/xLinked === false \? "X 未連携" : "X アカウント不明"/);
    const missing = page.slice(page.indexOf('"X 未連携"'));
    expect(missing.slice(0, 300)).toContain("フォロワー未取得");
  });

  it("Clerk が X なしと答えた人には表示名で別人の @ID を探さない", () => {
    const fn = queries.slice(queries.indexOf("export async function getPublicTrailByShareSlug"));
    expect(fn).toContain("const clerkSaysNoProfile = clerkAnswered && !clerkUsername;");
    // 表示名が @ID の形（英数字）でも、Clerk が X なしと答えたら @ID にしない
    expect(fn).toContain("if (clerkSaysNoProfile) username = null;");
    expect(fn).toContain("const nameForLookup = clerkSaysNoProfile ? null : u.name;");
    expect(fn).toContain("resolvePresenceTwitter(db, u.id, nameForLookup)");
    expect(fn).not.toMatch(/lookupCacheByDisplayNameFuzzy\(db, u\.name\)/);
  });
});

describe("メニュー／マイページのフォロワー空表示（1.0.5 点検）", () => {
  it("アカウント札は「—」を出さず、未取得／未連携にする", () => {
    const src = readFileSync("components/molecules/user-account-chip.tsx", "utf8");
    expect(src).not.toMatch(/フォロワー\s*—/);
    expect(src).toContain("フォロワー未取得");
    expect(src).toContain("X 未連携");
  });

  it("マイページのプロフィールも数を作らず未取得／未連携を出す", () => {
    const src = readFileSync("components/mypage/mypage-screen-view.tsx", "utf8");
    expect(src).toContain("フォロワー未取得");
    expect(src).toContain("X 未連携");
  });
});
