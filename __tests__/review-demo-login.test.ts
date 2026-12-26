/**
 * App Review 用デモアカウント（2026-12-10 build 575 却下、Guideline 2.1(a)）。
 *
 * 固定したいこと:
 *   - パスワードはハッシュとだけ比べる（リポに平文を置かない）
 *   - ID かパスワードが違えばセッションを出さない。総当たりは止まる
 *   - REVIEW_DEMO_LOGIN_ENABLED=false で止められる
 *   - デモの中身は「見本ユーザーの公開・自宅マスク外の足あと」だけから作る
 *   - すれ違いは見本ユーザー側を開封済みで入れる（実ユーザーに通知を鳴らさない）
 *   - ログイン画面の入口は clerk-sign-in.tsx の外（3 ボタン 168px の契約を壊さない）
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  normalizeReviewDemoInput,
  reviewDemoErrorMessage,
  REVIEW_DEMO_LOGIN_PATH,
} from "@/shared/review-demo";
import {
  checkReviewDemoCredentials,
  DEFAULT_REVIEW_DEMO_LOGIN_ID,
  handleReviewDemoLogin,
  isReviewDemoRateLimited,
  parseScryptHash,
  recordReviewDemoFailure,
  resetReviewDemoRateLimit,
  verifyScryptPassword,
} from "@/server/review-demo-login";
import {
  buildDemoEncounterRow,
  pickShowcasePlaces,
} from "@/modules/encounter/db/review-demo-data";
import { toGrid, toH3Cell } from "@/modules/encounter/core/geo";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function makeHash(password: string): string {
  const salt = crypto.randomBytes(16);
  const N = 1024;
  const hash = crypto.scryptSync(password, salt, 32, { N, r: 8, p: 1 });
  return ["scrypt", N, 8, 1, salt.toString("base64url"), hash.toString("base64url")].join("$");
}

describe("入力の整形", () => {
  it("前後の空白を落とし、空・長すぎ・型違いは null", () => {
    expect(normalizeReviewDemoInput({ loginId: " a ", password: " b " })).toEqual({ loginId: "a", password: "b" });
    expect(normalizeReviewDemoInput({ loginId: "", password: "b" })).toBeNull();
    expect(normalizeReviewDemoInput({ loginId: "a", password: "x".repeat(129) })).toBeNull();
    expect(normalizeReviewDemoInput({ loginId: 1, password: "b" })).toBeNull();
    expect(normalizeReviewDemoInput(null)).toBeNull();
  });

  it("エラー文言は英語も併記する（審査員が読む）", () => {
    expect(reviewDemoErrorMessage("invalid_credentials")).toMatch(/Incorrect/);
    expect(reviewDemoErrorMessage("network")).toMatch(/Network/);
  });
});

describe("パスワード照合", () => {
  it("既定のハッシュは読める形で入っている", () => {
    const src = read("server/review-demo-login.ts");
    const m = src.match(/"(scrypt\$[^"]+)"/);
    expect(m).not.toBeNull();
    expect(parseScryptHash(m![1])).not.toBeNull();
  });

  it("正しいパスワードだけ通る", () => {
    const encoded = makeHash("correct-horse");
    expect(verifyScryptPassword("correct-horse", encoded)).toBe(true);
    expect(verifyScryptPassword("correct-hors", encoded)).toBe(false);
    expect(verifyScryptPassword("correct-horse", "plain-text")).toBe(false);
  });

  it("ID とパスワードの両方が合うときだけ通る（ID は大文字小文字を区別しない）", () => {
    const env = { REVIEW_DEMO_PASSWORD_HASH: makeHash("pw-1") } as unknown as NodeJS.ProcessEnv;
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID, "pw-1", env)).toBe(true);
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID.toUpperCase(), "pw-1", env)).toBe(true);
    expect(checkReviewDemoCredentials("someone-else", "pw-1", env)).toBe(false);
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID, "pw-2", env)).toBe(false);
  });

  it("REVIEW_DEMO_PASSWORD があればそれだけで照合し、短すぎる値では誰も入れない", () => {
    const env = {
      REVIEW_DEMO_PASSWORD: "chosen-by-owner-1",
      REVIEW_DEMO_PASSWORD_HASH: makeHash("pw-1"),
    } as unknown as NodeJS.ProcessEnv;
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID, "chosen-by-owner-1", env)).toBe(true);
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID, "pw-1", env)).toBe(false);
    expect(checkReviewDemoCredentials("someone-else", "chosen-by-owner-1", env)).toBe(false);
    const short = { REVIEW_DEMO_PASSWORD: "short" } as unknown as NodeJS.ProcessEnv;
    expect(checkReviewDemoCredentials(DEFAULT_REVIEW_DEMO_LOGIN_ID, "short", short)).toBe(false);
  });

  it("N が大きすぎるハッシュは受け付けない（メモリを食わせない）", () => {
    expect(parseScryptHash(["scrypt", 1 << 20, 8, 1, "AAAAAAAAAAA", "A".repeat(22)].join("$"))).toBeNull();
  });
});

describe("ログインの入口（ネットワークを使わない経路）", () => {
  const saved = { ...process.env };
  beforeEach(() => resetReviewDemoRateLimit());
  afterEach(() => {
    process.env = { ...saved };
  });

  it("無効化できる", async () => {
    process.env.REVIEW_DEMO_LOGIN_ENABLED = "false";
    const r = await handleReviewDemoLogin({ body: { loginId: "a", password: "b" }, clientKey: "k" });
    expect(r).toEqual({ status: 403, body: { ok: false, error: "disabled" } });
  });

  it("形の悪い入力は 400、違うパスワードは 401 でセッションを出さない", async () => {
    process.env.REVIEW_DEMO_PASSWORD_HASH = makeHash("right");
    expect((await handleReviewDemoLogin({ body: {}, clientKey: "k" })).status).toBe(400);
    const r = await handleReviewDemoLogin({
      body: { loginId: DEFAULT_REVIEW_DEMO_LOGIN_ID, password: "wrong" },
      clientKey: "k",
    });
    expect(r).toEqual({ status: 401, body: { ok: false, error: "invalid_credentials" } });
  });

  it("10 回失敗すると 10 分止まる", async () => {
    const now = Date.now();
    for (let i = 0; i < 10; i++) recordReviewDemoFailure("ip", now);
    expect(isReviewDemoRateLimited("ip", now)).toBe(true);
    expect(isReviewDemoRateLimited("other", now)).toBe(false);
    expect(isReviewDemoRateLimited("ip", now + 11 * 60 * 1000)).toBe(false);
    const r = await handleReviewDemoLogin({ body: { loginId: "a", password: "b" }, clientKey: "ip" });
    expect(r.status).toBe(429);
  });

  it("本番の Vercel Function に口がある", () => {
    expect(REVIEW_DEMO_LOGIN_PATH).toBe("/api/auth/review-demo");
    expect(fs.existsSync(path.join(ROOT, "api/auth/review-demo.ts"))).toBe(true);
    expect(read("api/auth/review-demo.ts")).toContain("handleReviewDemoLogin");
  });
});

describe("デモの中身", () => {
  const cell = (lat: number, lng: number) => {
    const g = toGrid(lat, lng);
    return { h3R8: toH3Cell(g.latGrid, g.lngGrid, 8), ...g };
  };

  it("自宅マスクのセルは使わず、近い足あとは1つにまとめる", () => {
    const home = cell(35.7, 139.7);
    const akiba = cell(35.698, 139.773);
    const akibaAgain = cell(35.6981, 139.7731);
    const kyoto = cell(34.985, 135.758);
    const rows = [home, akiba, akibaAgain, kyoto].map((c, i) => ({
      ...c,
      municipality: `m${i}`,
      prefecture: "p",
    }));
    const places = pickShowcasePlaces(rows, home.h3R8);
    expect(places.map((p) => p.municipality)).toEqual(["m1", "m3"]);
    // 500m グリッドに丸めた値だけを使う
    expect(places[0].lat).toBe(akiba.latGrid);
  });

  it("すれ違いは小さい id を A にし、見本ユーザー側を開封済みにする", () => {
    const at = new Date("2026-12-01T03:00:00Z");
    const place = { lat: 35.698, lng: 139.773, municipality: "千代田区", prefecture: "東京都" };
    const a = buildDemoEncounterRow(50, 7, place, at);
    expect(a).toMatchObject({ userAId: 7, userBId: 50, dayKey: "2026-12-01", openedByB: null });
    expect(a.openedByA).toEqual(at);
    const b = buildDemoEncounterRow(5, 70, place, at);
    expect(b).toMatchObject({ userAId: 5, userBId: 70, openedByA: null });
    expect(b.openedByB).toEqual(at);
  });

  it("デモの足あとは private・manual（すれ違いマッチングに参加しない）", () => {
    const src = read("modules/encounter/db/review-demo-data.ts");
    expect(src).toMatch(/visibility:\s*"private"/);
    expect(src).toMatch(/source:\s*"manual"/);
    expect(src).toMatch(/eq\(locations\.visibility,\s*"public"\)/);
  });

  it("みんなの居場所はデモの閲覧者にだけ見本を足す", () => {
    const src = read("modules/encounter/api/presence.ts");
    expect(src).toMatch(/ctx\.user\.loginMethod === REVIEW_DEMO_LOGIN_METHOD/);
  });
});

describe("ログイン画面", () => {
  it("入口は app/sign-in.tsx に置き、clerk-sign-in.tsx には足さない", () => {
    expect(read("components/organisms/clerk-sign-in.tsx")).not.toContain("ReviewDemo");
    const page = read("app/sign-in.tsx");
    expect(page).toContain("<ReviewDemoLogin />");
    const comp = read("components/auth/review-demo-login.tsx");
    expect(comp).toContain("デモアカウントでログイン");
    expect(comp).toContain("secureTextEntry");
  });

  it("審査用 ID 欄は ASCII/latin キーボード向き（日本語かな入力にしない）", () => {
    const comp = read("components/auth/review-demo-login.tsx");
    expect(comp).toMatch(/keyboardType=\{Platform\.OS === "ios" \? "ascii-capable" : "email-address"\}/);
    expect(comp).toContain('autoCapitalize="none"');
    expect(comp).toContain("autoCorrect={false}");
    expect(comp).toContain("spellCheck={false}");
  });
});

describe("1.0.5 点検の残り直し", () => {
  it("ログアウト成功文言はログイン手段を名指ししない", () => {
    const src = read("app/logout.tsx");
    expect(src).not.toContain("X アカウントとの接続を安全に終了しました");
    expect(src).toContain("アカウントとの接続を安全に終了しました");
  });

  it("ゲスト固定ログイン CTA はタブバーの上に置く（ナビに食い込ませない）", () => {
    const src = read("components/organisms/one-tap-guest-shell.tsx");
    expect(src).toContain("tabInset - tabBar.scrollExtra");
    expect(src).toContain("bottom: tabBarOnlyHeight");
    expect(src).not.toContain("footerBottomInset");
  });
});
