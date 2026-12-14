/**
 * App Review 用デモアカウントのログイン（ID＋パスワード → Clerk のワンタイム ticket）。
 *
 * 流れ:
 *   1. ID とパスワードを照合する（パスワードは scrypt のハッシュとだけ比べる）
 *   2. 審査専用の Clerk ユーザーを external_id で探し、無ければ作る
 *   3. DB の users 行を loginMethod = "review_demo" で用意する
 *   4. ポスト・みんな・さがすに中身が出るよう、足あと・すれ違いを用意する（1回だけ）
 *   5. sign_in_tokens で ticket を作って返す。アプリは signIn.create({ strategy: "ticket" }) で入る
 *
 * ★審査員がアカウント削除を試すと DB の行は消える（Clerk のユーザーは残る）。
 *   次にデモでログインしたとき 3・4 をやり直すので、何度でも同じ状態から見られる。
 * ★無効にしたいときは Vercel の環境変数 REVIEW_DEMO_LOGIN_ENABLED=false。
 * ★パスワードは Vercel の環境変数 REVIEW_DEMO_PASSWORD（12文字以上）で決める。
 *   入っていればそれだけを使う。無いときは REVIEW_DEMO_PASSWORD_HASH か既定のハッシュで照合する
 *   （形式は scrypt$N$r$p$salt$hash、salt と hash は base64url）。
 */
import crypto from "node:crypto";
import * as dbModule from "./db.js";
import { getDb } from "./db/connection.js";
import { createSignInTicket } from "./native-auth-handoff.js";
import { ensureReviewDemoContent } from "../modules/encounter/db/review-demo-data.js";
import {
  REVIEW_DEMO_LOGIN_METHOD,
  normalizeReviewDemoInput,
  type ReviewDemoLoginError,
} from "../shared/review-demo.js";

/** App Store Connect の「ユーザー名」に入れる値 */
export const DEFAULT_REVIEW_DEMO_LOGIN_ID = "surechigai.review";

/**
 * パスワードの scrypt ハッシュ（パスワードそのものはリポに置かない）。
 * パスワードは 16 文字のランダム英数字で、App Store Connect の審査情報にだけ入れる。
 */
const DEFAULT_REVIEW_DEMO_PASSWORD_HASH =
  "scrypt$16384$8$1$bzgs-bX5zu9DzFnWc_QaHA$LpTvmo3s4MjBdm6ZRMgJrNyjnfublQx4pW2ddGnw0zI";

/** 審査専用 Clerk ユーザーの external_id（kimito.link の Clerk で他と重ならない名前） */
export const REVIEW_DEMO_CLERK_EXTERNAL_ID = "surechigai-app-review-demo";

const REVIEW_DEMO_DISPLAY_NAME = "審査用デモ";
const DEFAULT_REVIEW_DEMO_EMAIL = "surechigai-app-review@kimito.link";

const CLERK_API = "https://api.clerk.com/v1";

export type ReviewDemoLoginResult =
  | { status: 200; body: { ok: true; ticket: string } }
  | { status: 400 | 401 | 403 | 429 | 503; body: { ok: false; error: ReviewDemoLoginError } };

export function isReviewDemoLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.REVIEW_DEMO_LOGIN_ENABLED?.trim() !== "false";
}

// ---------------------------------------------------------------------------
// パスワード照合
// ---------------------------------------------------------------------------

type ParsedHash = { N: number; r: number; p: number; salt: Buffer; hash: Buffer };

export function parseScryptHash(value: string): ParsedHash | null {
  const parts = value.trim().split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = parts.slice(1, 4).map((x) => Number.parseInt(x, 10));
  if (![N, r, p].every((x) => Number.isInteger(x) && x > 0)) return null;
  // N は 2 の累乗。メモリを食い尽くさないよう上限も置く
  if (N > 1 << 17 || (N & (N - 1)) !== 0 || r > 16 || p > 4) return null;
  const salt = Buffer.from(parts[4], "base64url");
  const hash = Buffer.from(parts[5], "base64url");
  if (salt.length < 8 || hash.length < 16) return null;
  return { N, r, p, salt, hash };
}

export function verifyScryptPassword(password: string, encoded: string): boolean {
  const parsed = parseScryptHash(encoded);
  if (!parsed) return false;
  const derived = crypto.scryptSync(password, parsed.salt, parsed.hash.length, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: 256 * parsed.N * parsed.r,
  });
  return crypto.timingSafeEqual(derived, parsed.hash);
}

export const REVIEW_DEMO_MIN_PASSWORD_LENGTH = 12;

function sameText(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// 平文の環境変数と比べるときも scrypt を通してから定数時間で比べる（長さや中身を応答時間で漏らさない）
const PLAIN_COMPARE_SALT = crypto.randomBytes(16);
function samePassword(input: string, expected: string): boolean {
  const opts = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
  const a = crypto.scryptSync(input, PLAIN_COMPARE_SALT, 32, opts);
  const b = crypto.scryptSync(expected, PLAIN_COMPARE_SALT, 32, opts);
  return crypto.timingSafeEqual(a, b);
}

export function checkReviewDemoCredentials(
  loginId: string,
  password: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const expectedId = env.REVIEW_DEMO_LOGIN_ID?.trim() || DEFAULT_REVIEW_DEMO_LOGIN_ID;
  const idOk = sameText(loginId.toLowerCase(), expectedId.toLowerCase());
  const plain = env.REVIEW_DEMO_PASSWORD?.trim() ?? "";
  if (plain) {
    // 短すぎる値は設定ミスとして誰も入れない
    const plainOk = samePassword(password, plain);
    return plain.length >= REVIEW_DEMO_MIN_PASSWORD_LENGTH && idOk && plainOk;
  }
  const expectedHash = env.REVIEW_DEMO_PASSWORD_HASH?.trim() || DEFAULT_REVIEW_DEMO_PASSWORD_HASH;
  // ID が違ってもハッシュ計算はいつも行う（ID の当たり外れを応答時間で漏らさない）
  const pwOk = verifyScryptPassword(password, expectedHash);
  return idOk && pwOk;
}

// ---------------------------------------------------------------------------
// 失敗回数の制限（関数インスタンスごと。総当たりを遅くするための最低限）
// ---------------------------------------------------------------------------

const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES_PER_WINDOW = 10;
const failuresByKey = new Map<string, { count: number; resetAt: number }>();

export function isReviewDemoRateLimited(key: string, now = Date.now()): boolean {
  const entry = failuresByKey.get(key);
  if (!entry || entry.resetAt < now) return false;
  return entry.count >= MAX_FAILURES_PER_WINDOW;
}

export function recordReviewDemoFailure(key: string, now = Date.now()): void {
  const entry = failuresByKey.get(key);
  if (!entry || entry.resetAt < now) {
    failuresByKey.set(key, { count: 1, resetAt: now + FAILURE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (failuresByKey.size > 5_000) {
    for (const [k, v] of failuresByKey) if (v.resetAt < now) failuresByKey.delete(k);
  }
}

/** テスト用 */
export function resetReviewDemoRateLimit(): void {
  failuresByKey.clear();
}

// ---------------------------------------------------------------------------
// Clerk の審査専用ユーザー
// ---------------------------------------------------------------------------

async function clerkFetch(
  path: string,
  init: { method: "GET" | "POST"; body?: string },
): Promise<Response> {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) throw new Error("Clerk not configured");
  return fetch(`${CLERK_API}${path}`, {
    method: init.method,
    body: init.body,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
  });
}

async function findClerkDemoUserId(): Promise<string | null> {
  const res = await clerkFetch(
    `/users?external_id=${encodeURIComponent(REVIEW_DEMO_CLERK_EXTERNAL_ID)}&limit=1`,
    { method: "GET" },
  );
  if (!res.ok) {
    console.error("[review-demo] clerk user lookup failed", res.status);
    return null;
  }
  const list = (await res.json()) as Array<{ id?: unknown }>;
  const id = Array.isArray(list) ? list[0]?.id : null;
  return typeof id === "string" ? id : null;
}

function reviewDemoClerkEmail(): string {
  return process.env.REVIEW_DEMO_CLERK_EMAIL?.trim() || DEFAULT_REVIEW_DEMO_EMAIL;
}

/**
 * ★2026-12-14: メールアドレスの無いユーザーで ticket を使うと、Clerk が
 *   「The given token doesn't have an associated identification for the user who created it.」
 *   で signIn を断る（本番の審査用デモで確認）。作るときは必ずメールアドレスをつける。
 */
async function createClerkDemoUser(): Promise<string | null> {
  const res = await clerkFetch("/users", {
    method: "POST",
    body: JSON.stringify({
      external_id: REVIEW_DEMO_CLERK_EXTERNAL_ID,
      first_name: REVIEW_DEMO_DISPLAY_NAME,
      email_address: [reviewDemoClerkEmail()],
      skip_password_requirement: true,
      skip_password_checks: true,
    }),
  });
  if (!res.ok) {
    console.error("[review-demo] clerk user create failed", res.status);
    return null;
  }
  const json = (await res.json()) as { id?: unknown };
  return typeof json.id === "string" ? json.id : null;
}

/** 前に作ったメールアドレス無しのデモユーザーに、ticket で入れるようメールアドレスをつける */
async function ensureClerkDemoIdentification(userId: string): Promise<void> {
  const res = await clerkFetch(`/users/${encodeURIComponent(userId)}`, { method: "GET" });
  if (!res.ok) return;
  const user = (await res.json()) as { email_addresses?: unknown[]; username?: unknown };
  const hasEmail = Array.isArray(user.email_addresses) && user.email_addresses.length > 0;
  if (hasEmail || (typeof user.username === "string" && user.username)) return;
  const add = await clerkFetch("/email_addresses", {
    method: "POST",
    body: JSON.stringify({
      user_id: userId,
      email_address: reviewDemoClerkEmail(),
      verified: true,
      primary: true,
    }),
  });
  if (!add.ok) console.error("[review-demo] clerk email add failed", add.status);
}

async function ensureClerkDemoUserId(): Promise<string | null> {
  const override = process.env.REVIEW_DEMO_CLERK_USER_ID?.trim();
  if (override) return override;
  const found = await findClerkDemoUserId();
  if (found) {
    await ensureClerkDemoIdentification(found);
    return found;
  }
  return createClerkDemoUser();
}

// ---------------------------------------------------------------------------
// 本体
// ---------------------------------------------------------------------------

export async function handleReviewDemoLogin(input: {
  body: unknown;
  clientKey: string;
}): Promise<ReviewDemoLoginResult> {
  if (!isReviewDemoLoginEnabled()) {
    return { status: 403, body: { ok: false, error: "disabled" } };
  }
  if (isReviewDemoRateLimited(input.clientKey)) {
    return { status: 429, body: { ok: false, error: "too_many_attempts" } };
  }
  const creds = normalizeReviewDemoInput(input.body);
  if (!creds) {
    return { status: 400, body: { ok: false, error: "invalid_request" } };
  }
  if (!checkReviewDemoCredentials(creds.loginId, creds.password)) {
    recordReviewDemoFailure(input.clientKey);
    return { status: 401, body: { ok: false, error: "invalid_credentials" } };
  }

  try {
    const clerkUserId = await ensureClerkDemoUserId();
    if (!clerkUserId) return { status: 503, body: { ok: false, error: "unavailable" } };

    const openId = `clerk:${clerkUserId}`;
    let user = await dbModule.getUserByOpenId(openId);
    if (!user) {
      await dbModule.upsertUser({
        openId,
        name: REVIEW_DEMO_DISPLAY_NAME,
        email: null,
        loginMethod: REVIEW_DEMO_LOGIN_METHOD,
        lastSignedIn: new Date(),
      });
      user = await dbModule.getUserByOpenId(openId);
    }
    if (!user) return { status: 503, body: { ok: false, error: "unavailable" } };

    const db = await getDb();
    if (db) {
      try {
        await ensureReviewDemoContent(db, user.id);
      } catch (err) {
        // 中身の用意に失敗してもログインは通す（空でも入れないよりはよい）
        console.error("[review-demo] content seed failed:", err);
      }
    }

    const ticket = await createSignInTicket(clerkUserId);
    if (!ticket) return { status: 503, body: { ok: false, error: "unavailable" } };
    return { status: 200, body: { ok: true, ticket } };
  } catch (err) {
    console.error("[review-demo] login failed:", err);
    return { status: 503, body: { ok: false, error: "unavailable" } };
  }
}

/** Vercel / Express 共通: 失敗回数を数えるキー（先頭の x-forwarded-for） */
export function reviewDemoClientKey(headers: Record<string, unknown>, fallback = "unknown"): string {
  const fwd = headers["x-forwarded-for"];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (typeof raw === "string" && raw.trim()) return raw.split(",")[0].trim();
  return fallback;
}
