/**
 * アプリの画面のログイン確認が「Web 用の作り」に戻らないための見張り（2026-12-23 全アプリ点検）。
 *
 * 実損（iPhone 1.0.3）:
 * - 相手の軌跡 /u/[slug] が `Platform.OS === "web"` のときだけログイン状態を読み、アプリでは常に未ログイン扱い
 *   → ログイン済みの人に「はじめる」が出ていた。
 * - ログイン済みの印 hasClerkSessionHint() が Web の cookie / localStorage しか見ず、アプリでは常に「印なし」
 *   → ホームが Clerk の確認を1秒しか待たず、ログイン済みの人にゲスト画面（はじめる）を出していた。
 * - タブ外の画面の下のメニューが Web 専用で、アプリでは /u/ などにメニューが無かった。
 */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { hasClerkSessionHint, registerNativeSessionHintReader } from "../lib/clerk-public-routes";

const ROOT = resolve(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

const SCREEN_FILES = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "components"))];

describe("アプリの画面のログイン確認を Web 用の作りにしない", () => {
  afterEach(() => registerNativeSessionHintReader(null));

  it("アプリでは hasClerkSessionHint() が端末の印（ネイティブの読み手）を見る", () => {
    registerNativeSessionHintReader(() => true);
    expect(hasClerkSessionHint()).toBe(true);
    registerNativeSessionHintReader(() => false);
    expect(hasClerkSessionHint()).toBe(false);
  });

  it("ネイティブの読み手は起動時（最初の画面より前）に登録される", () => {
    const layout = readFileSync(join(ROOT, "app/_layout.tsx"), "utf8");
    expect(layout).toMatch(/import\s+"@\/lib\/auth\/native-session-hint"/);
    const hint = readFileSync(join(ROOT, "lib/auth/native-session-hint.ts"), "utf8");
    expect(hint).toMatch(/registerNativeSessionHintReader\(readNativeSessionHint\)/);
  });

  it("ログイン済みの印がある人は、Clerk の確認を1秒で打ち切らない", () => {
    const bridge = readFileSync(join(ROOT, "components/providers/clerk-auth-bridge.tsx"), "utf8");
    expect(bridge).toMatch(/authReadyTimeoutMs\(\{\s*platformOs: Platform\.OS,\s*hasSessionHint: hasClerkSessionHint\(\)\s*\}\)/);
    const policy = readFileSync(join(ROOT, "lib/auth/auth-ready-policy.ts"), "utf8");
    expect(policy).toMatch(/if \(input\.hasSessionHint\) return SIGNED_IN_HINT_WAIT_MS;/);
    expect(bridge).toMatch(/rememberNativeSession\(isAuthenticated\)/);
  });

  it("画面ファイルで、Web のときだけログイン状態をセットする書き方をしない", () => {
    // `if (Platform.OS === "web") { setIsAuthenticated(...) }` の形（/u/[slug] の旧実装）を拾う。
    const offenders: string[] = [];
    const re = /Platform\.OS\s*===\s*["']web["'][^\n]*\)\s*\{?\s*\n?[^\n]*setIs(?:Authenticated|SignedIn|LoggedIn)\(/;
    for (const f of SCREEN_FILES) {
      if (re.test(readFileSync(f, "utf8"))) offenders.push(relative(ROOT, f));
    }
    expect(offenders).toEqual([]);
  });

  it("Web 用の保存の印（hasClerkSessionInStorage）を使う画面は、アプリ用の判定も持つ", () => {
    const offenders: string[] = [];
    for (const f of SCREEN_FILES) {
      const src = readFileSync(f, "utf8");
      if (!/hasClerkSessionInStorage\(/.test(src)) continue;
      if (!/useAuth\(\)/.test(src)) offenders.push(relative(ROOT, f));
    }
    expect(offenders).toEqual([]);
  });
});

describe("タブ外の画面にも下のメニュー（Web・アプリ共通）", () => {
  const container = readFileSync(join(ROOT, "components/organisms/screen-container.tsx"), "utf8");
  const bar = readFileSync(join(ROOT, "components/organisms/web-fixed-tab-bar.tsx"), "utf8");

  it("下のメニュー部品はアプリでも描く（Web 専用の早期 return が無い）", () => {
    expect(bar).not.toMatch(/if\s*\(Platform\.OS\s*!==\s*["']web["']\)\s*return null/);
  });

  it("ScreenContainer はタブ外なら既定でメニューを付ける（Web 限定の条件に戻さない）", () => {
    expect(container).toMatch(/showFooter\s*\?\?\s*!inTabs/);
    // アプリ側（withChrome=false の分岐）でも描いている
    const nativeBranch = container.slice(container.indexOf("if (!withChrome)"));
    expect(nativeBranch.slice(0, 600)).toMatch(/<AppFixedTabBar\s*\/>/);
  });

  it("相手の軌跡 /u/[slug] はアプリでメニューを外さない", () => {
    const u = readFileSync(join(ROOT, "app/u/[slug].tsx"), "utf8");
    expect(u).toMatch(/showFooter=\{Platform\.OS !== "web"\}/);
  });

  it("/u/[slug] はアプリで戻るボタン付きの上のバーを出し、Web はログインの誘いを静的 HTML に残す", () => {
    const u = readFileSync(join(ROOT, "app/u/[slug].tsx"), "utf8");
    expect(u).toMatch(/leftElement: <HeaderBackButton onPress=\{goBackOrHome\} \/>/);
    expect(u).toMatch(/return \{ platformOs: "web", isAuthenticated: false, isAuthReady: true, webSessionHint \}/);
    expect(u).toMatch(/shouldShowGuestCta\(viewer\)/);
  });

  it("下のメニューはアプリでタブを積み重ねない（dismissTo で戻る）", () => {
    expect(bar).toMatch(/navigate\.toTabFromStack\(/);
    const routes = readFileSync(join(ROOT, "lib/navigation/app-routes.ts"), "utf8");
    expect(routes).toMatch(/router\.dismissTo\(/);
  });
});
