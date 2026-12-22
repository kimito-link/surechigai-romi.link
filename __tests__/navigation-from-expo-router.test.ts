/**
 * expo-router 56 以降は @react-navigation/* を使わず、中に自分の写しを持つ（2026-12-21、Expo SDK 58）。
 *
 * `@react-navigation/native` の ThemeProvider / useIsFocused / useFocusEffect などは expo-router の物とは別の context なので、
 * そこから読むとテーマが黙って外れ（地色 #F0F4F8 が効かず白のフラッシュ）、フォーカスの判定も届かない。
 * expo-router/react-navigation・expo-router/js-tabs から読む。依存からも外した（戻すと二重に入る）。
 * 動員ちゃれんじ #147 と同じ守り方。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const DIRS = ["app", "components", "features", "hooks", "lib", "modules", "shared"];

function collect(dir: string, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) collect(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
}

describe("画面遷移の部品は expo-router から読む", () => {
  it("@react-navigation/* を import していない", () => {
    const files: string[] = [];
    for (const d of DIRS) collect(join(ROOT, d), files);
    expect(files.length).toBeGreaterThan(100);
    const hits = files
      .filter((f) => /from\s+["']@react-navigation\//.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(ROOT.length + 1));
    expect(hits).toEqual([]);
  });

  it("package.json に @react-navigation/* が無い", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
    expect(names.filter((n) => n.startsWith("@react-navigation/"))).toEqual([]);
  });

  it("地色のテーマは expo-router/react-navigation の ThemeProvider で渡す", () => {
    const stack = readFileSync(join(ROOT, "components", "providers", "app-navigation-stack.tsx"), "utf8");
    expect(stack).toMatch(/import \{[^}]*ThemeProvider[^}]*\} from "expo-router\/react-navigation"/);
  });
});
