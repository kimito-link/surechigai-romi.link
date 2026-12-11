/**
 * App Review 用デモアカウントのログイン（Vercel Functions）。
 * 実処理は server/review-demo-login.ts。開発用 Express も同じ関数を呼ぶ。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, error: "invalid_request" });
    return;
  }
  const { handleReviewDemoLogin, reviewDemoClientKey } = await import(
    "../../server/review-demo-login.js"
  );
  const result = await handleReviewDemoLogin({
    body: req.body,
    clientKey: reviewDemoClientKey(req.headers as Record<string, unknown>),
  });
  res.status(result.status).json(result.body);
}
