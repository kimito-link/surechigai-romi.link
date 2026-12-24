/**
 * App Review 用デモのセッション（Clerk を通さない）。署名と照合だけを持つ小さなモジュール。
 *
 * なぜ別にしたか（2026-12-25）:
 *   - 共有の Clerk（kimito.link が primary）は識別子が全部無効で、デモユーザーに ticket で入れない。
 *   - 既存のアプリ用セッション（server/_core/sdk.ts の verifySession）は JWT_SECRET が要るが、
 *     本番の Vercel には無い。足すと、眠っている古いセッションの口（twitter-routes 等）まで動き出す。
 *   そこで、デモ専用の鍵を CLERK_SECRET_KEY から HMAC で導き（環境変数を増やさない）、
 *   照合したあと DB の users.loginMethod が review_demo の人だけを通す。
 * ★鍵そのものは保存しない。CLERK_SECRET_KEY を替えるとデモのセッションは切れる（もう一度ログインすれば戻る）。
 */
import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

/** JWT の typ。ほかのセッションと取り違えない */
const REVIEW_DEMO_SESSION_TYP = "surechigai-review-demo";
const KEY_LABEL = "surechigai-review-demo-session-v1";

function reviewDemoSessionKey(env: NodeJS.ProcessEnv = process.env): Uint8Array {
  const base = env.CLERK_SECRET_KEY?.trim();
  if (!base) throw new Error("CLERK_SECRET_KEY is not set");
  return new Uint8Array(crypto.createHmac("sha256", base).update(KEY_LABEL).digest());
}

export async function signReviewDemoSession(
  openId: string,
  expiresInMs: number,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const exp = Math.floor((Date.now() + expiresInMs) / 1000);
  return new SignJWT({ openId })
    .setProtectedHeader({ alg: "HS256", typ: REVIEW_DEMO_SESSION_TYP })
    .setExpirationTime(exp)
    .sign(reviewDemoSessionKey(env));
}

/** 照合できれば openId、だめなら null（例外は投げない） */
export async function verifyReviewDemoSession(
  token: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload, protectedHeader } = await jwtVerify(token, reviewDemoSessionKey(env), {
      algorithms: ["HS256"],
    });
    if (protectedHeader.typ !== REVIEW_DEMO_SESSION_TYP) return null;
    const openId = (payload as Record<string, unknown>).openId;
    return typeof openId === "string" && openId ? openId : null;
  } catch {
    return null;
  }
}
