#!/usr/bin/env node
/**
 * scripts/vercel-output-guard.mjs
 *
 * `vercel build` が作った道順（.vercel/output/config.json）を、デプロイ前に確かめて直す。
 *
 * ■ なぜ必要か（2026-12-05・web-ios-android#369 / #370）
 *   本番で「無いファイル」（古い画面が頼む、もう無い JS チャンクなど）を頼むと、
 *   トップの HTML が 200 で返り、ブラウザが「MIME type text/html」「AsyncRequireError」で止まっていた。
 *   9/6 に dist/404.html を出す直し（scripts/emit-404.cjs）は入っていて、今も動いている。
 *   原因は Vercel CLI の側だった。package.json に express があると、CLI が
 *   「Express のアプリ」とみなして、道順の最後に {"src":"/(.*)","dest":"/"} を足す
 *   （@vercel/frameworks の express などの defaultRoutes と同じ形）。
 *   このリポの express はローカル用のサーバー（server/_core）だけで、Vercel に
 *   Express の関数は無い。なのに道順だけが残り、無いファイルが全部 "/"（index.html）に化けて、
 *   404.html まで届かなかった。デプロイのたびに `vercel@latest` を入れているので、
 *   CLI の版が上がった日から黙って起きた。
 *
 * ■ すること
 *   1. 行き先の関数が無い「全部を / へ」の道順だけを取り除く（関数があるなら触らない）。
 *   2. 取り除いた後の道順で、無いファイル（JS・画像・フォント・LP）が 404.html に届くかを
 *      確かめる。届かなければ赤にしてデプロイを止める（CLI がまた別の形で足しても気づける）。
 *
 * ■ 判定しないこと
 *   - 本番の実際の応答（→ デプロイ後に scripts/qa/check-missing-assets-404.mjs が見る）
 *   - 実在するファイルの中身
 *
 * 使い方: node scripts/vercel-output-guard.mjs [.vercel/output]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** 無いはずのパス。どれも 404.html に届かなければならない。 */
export const MISSING_PATHS = [
  "/_expo/static/js/web/__missing__-00000000000000000000000000000000.js",
  "/assets/__missing__.png",
  "/fonts/__missing__.woff2",
  "/lp/__missing__.png",
];

/** 行き先の関数が無い「全部を / へ」の道順か。 */
export function isOrphanBackendFallback(route, hasFunction) {
  if (!route || route.handle || route.status) return false;
  if (route.dest !== "/") return false;
  if (typeof route.src !== "string") return false;
  const re = new RegExp(route.src);
  if (!re.test("/__any__/path.js")) return false; // 全部を拾うものだけ
  return !hasFunction("/") && !hasFunction("/index");
}

/**
 * filesystem の後から error の前までの道順で、このパスを書き換えてしまうものを探す。
 * 何にも当たらなければ error の段（404.html）へ届く。
 */
export function rewriteThatSwallows(routes, path) {
  const fsIdx = routes.findIndex((r) => r.handle === "filesystem");
  if (fsIdx < 0) return null;
  for (let i = fsIdx + 1; i < routes.length; i++) {
    const r = routes[i];
    if (r.handle) break; // error / miss などの次の段
    if (typeof r.src !== "string") continue;
    if (!new RegExp(r.src).test(path)) continue;
    if (r.status && !r.dest) return r.status === 404 ? null : { index: i, route: r };
    if (r.dest) return { index: i, route: r };
  }
  return null;
}

export function hasErrorTo404(routes) {
  const errIdx = routes.findIndex((r) => r.handle === "error");
  if (errIdx < 0) return false;
  return routes
    .slice(errIdx + 1)
    .some((r) => !r.handle && r.status === 404 && r.dest === "/404.html");
}

/** config を直して、残った問題を返す。 */
export function guardConfig(config, hasFunction) {
  const removed = [];
  const routes = [];
  for (const r of config.routes ?? []) {
    if (isOrphanBackendFallback(r, hasFunction)) removed.push(r);
    else routes.push(r);
  }
  const problems = [];
  if (!hasErrorTo404(routes)) problems.push("handle:error の後に 404.html へ送る道順がありません");
  for (const p of MISSING_PATHS) {
    const hit = rewriteThatSwallows(routes, p);
    if (hit) problems.push(`${p} が #${hit.index} ${JSON.stringify(hit.route)} に吸い込まれ、404 になりません`);
  }
  return { config: { ...config, routes }, removed, problems };
}

function main() {
  const outDir = process.argv[2] ?? ".vercel/output";
  const file = join(outDir, "config.json");
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    console.error(`[vercel-output-guard] 🔴 ${file} を読めません（vercel build の後に走らせる）`);
    process.exit(1);
  }
  const hasFunction = (p) => existsSync(join(outDir, "functions", `${p === "/" ? "index" : p.replace(/^\//, "")}.func`));
  const { config, removed, problems } = guardConfig(JSON.parse(raw), hasFunction);
  for (const r of removed) {
    console.log(`[vercel-output-guard] 行き先の関数が無い道順を外しました: ${JSON.stringify(r)}`);
  }
  if (removed.length) writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  if (problems.length) {
    for (const p of problems) console.error(`[vercel-output-guard] 🔴 ${p}`);
    console.error("   → 無いファイルにトップの HTML が 200 で返り、古い画面が「Loading module failed」で止まります。");
    process.exit(1);
  }
  console.log(`[vercel-output-guard] ✅ 無いファイル ${MISSING_PATHS.length} 種はすべて 404.html に届きます`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
