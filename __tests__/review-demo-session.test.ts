/**
 * 審査用デモのセッション（2026-12-25）。共有の Clerk では ticket が通らない（識別子が全部無効）ので、
 * デモ専用の鍵で署名したセッションに替えた。取り違え・偽造で入れないことと、アプリ側の流れを見張る。
 */
import fs from "node:fs";
import path from "node:path";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { signReviewDemoSession, verifyReviewDemoSession } from "@/server/review-demo-session";

const ROOT = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const env = { CLERK_SECRET_KEY: "sk_test_review_demo_key" } as unknown as NodeJS.ProcessEnv;

describe("デモのセッションの署名と照合", () => {
  it("署名したものは同じ鍵で読める", async () => {
    const t = await signReviewDemoSession("clerk:user_demo", 60_000, env);
    expect(await verifyReviewDemoSession(t, env)).toBe("clerk:user_demo");
  });

  it("鍵が違う・期限切れ・空は通さない", async () => {
    const t = await signReviewDemoSession("clerk:user_demo", 60_000, env);
    const other = { CLERK_SECRET_KEY: "sk_test_other" } as unknown as NodeJS.ProcessEnv;
    expect(await verifyReviewDemoSession(t, other)).toBeNull();
    const expired = await signReviewDemoSession("clerk:user_demo", -60_000, env);
    expect(await verifyReviewDemoSession(expired, env)).toBeNull();
    expect(await verifyReviewDemoSession("", env)).toBeNull();
    expect(await verifyReviewDemoSession(undefined, env)).toBeNull();
  });

  it("CLERK_SECRET_KEY そのもので署名した JWT（デモ用の typ でないもの）は通さない", async () => {
    const raw = new TextEncoder().encode(env.CLERK_SECRET_KEY as string);
    const forged = await new SignJWT({ openId: "clerk:user_demo" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setExpirationTime(Math.floor(Date.now() / 1000) + 60)
      .sign(raw);
    expect(await verifyReviewDemoSession(forged, env)).toBeNull();
  });
});

describe("サーバーとアプリの流れ", () => {
  it("サーバーは Clerk の ticket を作らず、デモのセッションを返す", () => {
    const src = read("server/review-demo-login.ts");
    expect(src).not.toContain("createSignInTicket");
    expect(src).toContain("signReviewDemoSession");
  });

  it("Bearer のデモのセッションは loginMethod が review_demo の人だけ通す", () => {
    const src = read("server/_core/sdk.ts");
    expect(src).toContain("verifyReviewDemoSession");
    expect(src).toMatch(/user\.loginMethod !== REVIEW_DEMO_LOGIN_METHOD\) return null/);
  });

  it("アプリはデモで signIn.create（ticket）を呼ばず、セッションを SecureStore に置いて戻す", () => {
    const src = read("components/providers/clerk-auth-bridge.tsx");
    const demo = src.slice(src.indexOf("const loginWithReviewDemo"), src.indexOf("const [authReadyTimeout"));
    expect(demo).not.toContain("signIn.create");
    expect(demo).toContain("Auth.setSessionToken(data.session)");
    expect(src).toContain("info?.loginMethod === REVIEW_DEMO_LOGIN_METHOD");
  });

  it("tRPC は Clerk のトークンが無いとき保存したセッションを使う", () => {
    expect(read("lib/auth-token.ts")).toContain("return Auth.getSessionToken();");
  });
});
