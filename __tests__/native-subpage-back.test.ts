/**
 * ネイティブのタブ外画面に戻るボタンがあるか（2026-11-13 総点検）。
 * ScreenContainer はネイティブでヘッダーを描かず、Stack も headerShown:false なので、
 * 画面名を渡さないと戻る手段が画面端スワイプだけになる。
 * あわせて、Web のタブアイコン対応表がネイティブ側と揃っているか（さがすタブが「!」になっていた）。
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

describe("ネイティブのタブ外画面の戻るボタン", () => {
  it("ScreenContainer がネイティブのタブ外画面にもヘッダー（戻る・メニュー）と下のメニューを既定で出す", () => {
    // ★2026-12-23: 相手の軌跡 /u/ でヘッダー・下のメニュー・ハンバーガーメニューが無かった（りんくさん実機）
    const src = read("components/organisms/screen-container.tsx");
    expect(src).toMatch(/Platform\.OS !== "web" && !withChrome && !inTabs && nativeChrome/);
    expect(src).toMatch(/nativeChrome = true/);
    expect(src).toContain("<HeaderBackButton onPress={goBackOrHome} />");
    expect(src).toMatch(/showNativeChrome \? subpageHeader/);
  });

  it("Web のタブ外画面もアプリと同じ細いヘッダー（戻る＋画面名）を使う（画面ごとの太いヘッダーに戻さない。2026-12-26）", () => {
    // ★りんくさん「WEB 版もヘッダー・フッターなどコンポーネント化ができてない。アプリ版と同じにして」
    const src = read("components/organisms/screen-container.tsx");
    expect(src).toMatch(/embedHeader \? headerSlot \?\? subpageHeader/);
    expect(src).not.toMatch(/<AppHeader \{\.\.\.headerProps\} \/>/);
    const header = src.slice(src.indexOf("const subpageHeader"), src.indexOf("const content"));
    expect(header).toMatch(/variant="compact"/);
    expect(header).toMatch(/showTagline=\{false\}/);
  });

  it("共通の枠を外すのは、画面側で AppHeader を描くログアウト画面だけ", () => {
    const offenders: string[] = [];
    for (const f of [
      "app/premium.tsx",
      "app/special-thanks.tsx",
      "app/review.tsx",
      "app/u/[slug].tsx",
      "app/zukan/[prefecture].tsx",
      "components/legal/legal-page.tsx",
      "components/visit/visit-screen-view.tsx",
      "components/photo-import/photo-import-screen.tsx",
    ]) {
      if (/nativeChrome=\{false\}/.test(read(f))) offenders.push(f);
    }
    expect(offenders).toEqual([]);
    const logout = read("app/logout.tsx");
    expect(logout).toMatch(/nativeChrome=\{false\}/);
    expect(logout).toContain("<AppHeader />");
  });

  it("規約などは Web・アプリとも自前の見出しを出さない（共通ヘッダーと二重にしない。2026-12-26 から Web も）", () => {
    const src = read("components/legal/legal-page.tsx");
    expect(src).toMatch(/nativeTitle=\{title\}/);
    expect(src).not.toMatch(/styles\.header\b/);
    // 戻るは共通ヘッダー側（ScreenContainer の HeaderBackButton → goBackOrHome。履歴なしでもホームへ）
    expect(read("components/organisms/screen-container.tsx")).toContain("<HeaderBackButton onPress={goBackOrHome} />");
  });

  it("戻るは履歴が無いときホームへ置き換える（navigateBack に1つにまとめる）", () => {
    expect(read("components/molecules/native-subpage-bar.tsx")).toMatch(/export function goBackOrHome\(\) \{\s*navigateBack\(\);/);
    expect(read("lib/navigation/app-routes.ts")).toMatch(/if \(router\.canGoBack\(\)\) \{\s*router\.back\(\);\s*return;\s*\}\s*router\.replace\(STATIC_ROUTES\.HOME_ROOT/);
  });

  it.each([["app/u/[slug].tsx"], ["app/zukan/[prefecture].tsx"]])(
    "%s は画面名を渡す",
    (file) => {
      const src = read(file);
      expect(src).toMatch(/nativeTitle=|title: "軌跡"/);
    },
  );

  it("ネイティブのログイン画面に戻る帯がある", () => {
    expect(read("components/auth/auth-page-shell.tsx")).toContain("<NativeSubpageBar");
  });

  it("ネイティブのログイン画面は下端のセーフエリアを枠に効かせる（Sign in がシステムナビに沈まない）", () => {
    const src = read("components/auth/auth-page-shell.tsx");
    expect(src).toContain('SafeAreaView');
    expect(src).toMatch(/edges=\{bottomSafeEdges\}/);
    expect(src).toMatch(/\["bottom"\]/);
  });

  it("ログイン済みの人には、呼び出し側が出し分けを忘れても「はじめる」を出さない", () => {
    expect(read("components/molecules/inline-login-prompt.tsx")).toContain("if (isAuthenticated) return null");
  });

  it.each([
    ["app/premium.tsx"],
    ["app/special-thanks.tsx"],
    ["app/review.tsx"],
    ["components/photo-import/photo-import-screen.tsx"],
  ])("%s は画面名を渡している", (file) => {
    const src = read(file);
    const containers = src.match(/<ScreenContainer[^>]*>/g) ?? [];
    expect(containers.length).toBeGreaterThan(0);
    for (const tag of containers) expect(tag).toContain("nativeTitle=");
  });

  it("訪問申告は headerProps.title で帯が出る", () => {
    expect(read("components/visit/visit-screen-view.tsx")).toMatch(/title: "訪問申告"/);
  });
});

describe("タブアイコンの対応表", () => {
  const keys = (src: string) => {
    const body = src.slice(src.indexOf("MAPPING"), src.indexOf("};", src.indexOf("MAPPING")));
    return new Set(
      [...body.matchAll(/^\s*"?([a-z][a-z.]*)"?\s*:/gm)].map((m) => m[1]),
    );
  };
  it("Web 版がネイティブ版の名前をすべて持つ", () => {
    const native = keys(read("components/atoms/icon-symbol.tsx"));
    const web = keys(read("components/atoms/icon-symbol.web.tsx"));
    const missing = [...native].filter((k) => !web.has(k));
    expect(missing).toEqual([]);
    expect(web.has("globe.asia.australia.fill")).toBe(true);
  });
});
