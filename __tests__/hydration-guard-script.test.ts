import vm from "node:vm";
import { describe, expect, it } from "vitest";

import { hydrationGuardScript } from "../lib/web/hydration-guard-script";

// SPA フォールバック（Vercel の catch-all が index.html を返す /u/<slug> や /zukan/<県>）では、
// 書き出したときの画面とブラウザで描く画面が違い、React #418 になる。そのときだけ hydrate をやめる。
function run(rendered: string, pathname: string): boolean | undefined {
  const script = hydrationGuardScript(rendered);
  if (!script) return undefined;
  const sandbox: Record<string, unknown> = { location: { pathname } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return Object.getOwnPropertyDescriptor(sandbox, "__EXPO_ROUTER_HYDRATE__") ? false : true;
}

describe("hydrationGuardScript", () => {
  it("書き出した画面と同じ URL なら hydrate を止めない", () => {
    expect(run("/", "/")).toBe(true);
    expect(run("/", "/index.html")).toBe(true);
    expect(run("/nearby", "/nearby")).toBe(true);
    expect(run("/nearby", "/nearby/")).toBe(true);
    expect(run("/nearby", "/nearby.html")).toBe(true);
    expect(run("/zukan", "/zukan")).toBe(true);
  });

  it("index.html が別の URL に返されたとき（SPA フォールバック）は hydrate を止める", () => {
    expect(run("/", "/u/someone")).toBe(false);
    expect(run("/", "/zukan/%E6%9D%B1%E4%BA%AC%E9%83%BD")).toBe(false);
    expect(run("/+not-found", "/nonexistent")).toBe(false);
  });

  it("動的ルートの書き出し（[param] のまま）は常に hydrate を止める", () => {
    expect(run("/zukan/[prefecture]", "/zukan/東京都")).toBe(false);
    expect(run("/u/[slug]", "/u/abc")).toBe(false);
  });

  it("pathname が無いときは何も差し込まない", () => {
    expect(hydrationGuardScript(undefined)).toBeNull();
  });
});

describe("hydrationGuardScript の埋め込み", () => {
  it("</script> や行区切りを含む pathname でもスクリプトから抜け出さない", () => {
    const script = hydrationGuardScript("/a</script><script>alert(1)</script>\u2028x") as string;
    expect(script).not.toContain("</script>");
    expect(script).not.toContain("<");
    expect(script).not.toContain("\u2028");
    // 逃がしても値は同じに読める
    expect(run("/a</script>\u2028x", "/a</script>\u2028x")).toBe(true);
  });
});
