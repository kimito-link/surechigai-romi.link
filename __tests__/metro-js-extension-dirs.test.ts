/**
 * Metro（Web・アプリのバンドル）は、相対 import の ".js" を ".ts" へ読み替える範囲を
 * metro.config.cjs の isProjectSource（ディレクトリ名の正規表現）で決めている。
 * その外のディレクトリで ".js" 付きの import を書くと、Vercel のビルドが
 * 「Unable to resolve module ../lib/xxx.js」で落ちる。
 * ★2026-12-28: #333 で shared/store-update.ts に ".js" を付けたら本番デプロイが落ちた
 *   （shared/ が範囲に入っていなかった）。Node ESM（Vercel Functions）は ".js" が要り、
 *   Metro は範囲内でしか読み替えないので、両方を満たすにはここをそろえておく。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");
/** Metro が束ねない（サーバー・スクリプト専用の）ディレクトリ */
const NOT_BUNDLED = new Set(["server", "api", "scripts", "drizzle", "__tests__", "node_modules", "dist", ".expo", ".vercel"]);
const JS_IMPORT_RE = /from\s+["']\.\.?\/[^"']+\.js["']/;

function metroDirs(): string[] {
  const src = fs.readFileSync(path.join(ROOT, "metro.config.cjs"), "utf8");
  const m = src.match(/\[\/\\\\\]\(([a-z|]+)\)\[\/\\\\\]\/\.test\(origin\)/);
  if (!m) throw new Error("metro.config.cjs の isProjectSource の正規表現が見つからない");
  return m[1].split("|");
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(full);
  }
  return out;
}

describe("Metro が .js を .ts に読み替える範囲", () => {
  it("正規表現からディレクトリ名を読める", () => {
    expect(metroDirs()).toContain("lib");
  });

  it("束ねられうるディレクトリで .js 付き import を使うファイルは、すべて範囲に入っている", () => {
    const dirs = new Set(metroDirs());
    const outside: string[] = [];
    for (const top of fs.readdirSync(ROOT, { withFileTypes: true })) {
      if (!top.isDirectory() || NOT_BUNDLED.has(top.name) || top.name.startsWith(".")) continue;
      for (const file of walk(path.join(ROOT, top.name))) {
        if (!JS_IMPORT_RE.test(fs.readFileSync(file, "utf8"))) continue;
        const rel = path.relative(ROOT, file).split(path.sep);
        if (!rel.slice(0, -1).some((seg) => dirs.has(seg))) outside.push(rel.join("/"));
      }
    }
    expect(outside).toEqual([]);
  });
});
