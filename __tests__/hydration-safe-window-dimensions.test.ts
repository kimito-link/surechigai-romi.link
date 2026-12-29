/**
 * Web の hydration エラー #418 の再発防止（2026-12-29）。
 * 書き出し時（SSR）は幅 0、ブラウザでは本当の幅になるので、react-native の useWindowDimensions を
 * そのまま使うと、幅で形を変える所で書き出しの HTML と最初の描画が食い違う。
 * 画面のコードは hooks/use-window-dimensions.ts（useSyncExternalStore の getServerSnapshot）を使う。
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(__dirname, "..");
// 認証画面の2ファイルは「import を足すとチャンク分割がずれる」注意書きがあるので触らない（/sign-in は SSR の対象外）
const ALLOW = new Set(["components/auth/clerk-mount-fallback.tsx", "components/auth/auth-page-shell.tsx", "hooks/use-window-dimensions.ts"]);
// auth-page-shell は import を足さずに同じ直し方をしている（下のテスト）

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "__tests__" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(p);
  }
  return out;
}

describe("幅は hydration で食い違わない読み方をする", () => {
  it("react-native から useWindowDimensions を import していない", () => {
    const bad: string[] = [];
    for (const dir of ["app", "components", "hooks", "lib"]) {
      for (const f of walk(join(root, dir))) {
        const rel = relative(root, f).replace(/\\/g, "/");
        if (ALLOW.has(rel)) continue;
        const src = readFileSync(f, "utf8");
        if (/import\s*\{[^}]*\buseWindowDimensions\b[^}]*\}\s*from\s*["']react-native["']/.test(src)) bad.push(rel);
      }
    }
    expect(bad).toEqual([]);
  });

  it("useResponsive も同じ読み方（Dimensions.get を描画の初期値にしない）", () => {
    const src = readFileSync(join(root, "hooks/use-responsive.ts"), "utf8");
    expect(src).toContain('from "@/hooks/use-window-dimensions"');
    expect(src).not.toMatch(/useState\(\s*\(\)\s*=>\s*\{\s*const\s*\{[^}]*\}\s*=\s*Dimensions\.get/);
  });

  it("サーバーの値は書き出し時の react-native-web と同じ 0×0", () => {
    const src = readFileSync(join(root, "hooks/use-window-dimensions.ts"), "utf8");
    expect(src).toMatch(/SERVER_WINDOW[^=]*=\s*Object\.freeze\(\{\s*width:\s*0,\s*height:\s*0/);
    expect(src).toContain("useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)");
  });
});

describe("ログイン画面（import を足さない決まりの画面）も幅をそろえる", () => {
  it("auth-page-shell は Web で useSyncExternalStore（サーバー 0）の幅を使う", () => {
    const src = readFileSync(join(root, "components/auth/auth-page-shell.tsx"), "utf8");
    expect(src).toMatch(/useSyncExternalStore\(\s*subscribeWindowWidth,[\s\S]*?\(\)\s*=>\s*0,?\s*\)/);
    expect(src).toMatch(/const width = Platform\.OS === "web" \? webWidth : nativeWidth;/);
  });
});

describe("端末（User-Agent）で変わる表示も hydration のあとで切り替える", () => {
  it("姉妹アプリの欄と PWA の案内は useUserAgent を使う（描画中に navigator を読まない）", () => {
    for (const f of ["components/molecules/kimito-sibling-apps-section.tsx", "hooks/use-pwa-install.ts"]) {
      const src = readFileSync(join(root, f), "utf8");
      expect(src, f).toContain('from "@/hooks/use-user-agent"');
      expect(src, f).not.toContain("navigator.userAgent");
    }
  });
});
