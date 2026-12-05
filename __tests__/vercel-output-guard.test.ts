import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guardConfig, MISSING_PATHS, rewriteThatSwallows } from "../scripts/vercel-output-guard.mjs";

// 2026-12-05 の本番デプロイで `vercel build` が実際に作った道順（filesystem 以降）。
// #58 の {"src":"/(.*)","dest":"/"} は package.json の express を見て CLI が足したもので、
// 無いファイルが全部トップの HTML（200）になっていた（web-ios-android#369 / #370）。
const realRoutes = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "vercel-routes-2026-12-05.json"), "utf8"),
);
const noFunctions = () => false;

describe("vercel-output-guard", () => {
  it("本番の道順のままだと、無いファイルが / に吸い込まれる（直す前の再現）", () => {
    for (const p of MISSING_PATHS) {
      expect(rewriteThatSwallows(realRoutes, p)?.route).toEqual({ src: "/(.*)", dest: "/" });
    }
  });

  it("行き先の関数が無い「全部を / へ」だけを外し、無いファイルが 404.html に届く", () => {
    const { config, removed, problems } = guardConfig({ version: 3, routes: realRoutes }, noFunctions);
    expect(removed).toEqual([{ src: "/(.*)", dest: "/" }]);
    expect(problems).toEqual([]);
    expect(config.routes).toHaveLength(realRoutes.length - 1);
    // 画面のルート（index.html への書き換え）は残っている
    expect(rewriteThatSwallows(config.routes, "/mypage")?.route.dest).toBe("/index.html");
  });

  it("本当に Express の関数があるなら、その道順は外さず赤にする", () => {
    const { removed, problems } = guardConfig({ version: 3, routes: realRoutes }, (p: string) => p === "/");
    expect(removed).toEqual([]);
    expect(problems.length).toBe(MISSING_PATHS.length);
  });

  it("404.html へ送る段が無ければ赤にする", () => {
    const routes = realRoutes.filter((r: { dest?: string }) => r.dest !== "/404.html");
    const { problems } = guardConfig({ version: 3, routes }, noFunctions);
    expect(problems.some((p: string) => p.includes("404.html へ送る道順"))).toBe(true);
  });
});
