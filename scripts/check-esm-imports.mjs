#!/usr/bin/env node
/**
 * server/・api/・modules/配下の相対importに拡張子（.js/.json）が付いているかを検査する。
 *
 * TypeScriptのtsc --noEmitは拡張子省略importをTS2835警告として出すだけでビルドは通すが、
 * Vercel FunctionsのNode ESM実行環境では実際にモジュール解決が失敗しランタイムエラーになる
 * （2026-07-06、/api/sweepが本番で全数落ちる障害の原因）。
 * modules/ は server/ からランタイムでimportされるため対象に含める（2026-07-14追加）。
 * ★2026-12-28: server/・api/・modules/ から相対importでたどれる lib/・shared/ などのファイルも見る。
 *   #327 で lib/kimito-followers.ts（本家から同期）が "./kimito-person-core" を拡張子なしで読み、
 *   共有ページ /u/ の HTML が既定画像（紺のカード）に落ちた（known-good の計器が 12-27 から赤）。
 *   入口のディレクトリだけを見ていたので素通りしていた。
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const TARGET_DIRS = ["server", "api", "modules"];
const IMPORT_RE = /(?:from\s+|import\s*\(\s*)["'](\.[^"']+)["']/g;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

/** 1ファイル分の中身から、拡張子省略の相対importを拾う。純粋関数 */
function findViolations(content) {
  const found = [];
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(content)) !== null) {
    const spec = match[1];
    if (!/\.(js|json|jsx|mjs|cjs)$/.test(spec)) {
      const line = content.slice(0, match.index).split("\n").length;
      found.push({ line, spec });
    }
  }
  return found;
}

// --selftest: 検査そのものが毒を見逃さないか（ファイルを読まずに判定だけ確かめる）
if (process.argv.includes("--selftest")) {
  const cases = [
    ['import { a } from "./foo";', 1, "★毒: 拡張子なし"],
    ['const m = await import("../bar");', 1, "★毒: 動的importの拡張子なし"],
    ['import { a } from "./foo.js";\nimport b from "./c.json";', 0, "拡張子あり"],
    ['import { z } from "zod";', 0, "パッケージ名は対象外"],
  ];
  let ng = 0;
  for (const [src, want, label] of cases) {
    const got = findViolations(src).length;
    const ok = got === want;
    if (!ok) ng += 1;
    console.log(`${ok ? "✅" : "❌"} ${label} → ${got}件（期待 ${want}件）`);
  }
  process.exit(ng === 0 ? 0 : 1);
}

/** import 先の指定（"./foo.js" / "./foo"）から実在する .ts/.tsx を探す。見つからなければ null。 */
function resolveLocal(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const stem = base.replace(/\.(js|jsx|mjs|cjs)$/, "");
  for (const cand of [`${stem}.ts`, `${stem}.tsx`, path.join(stem, "index.ts"), path.join(stem, "index.tsx")]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

/** 入口のファイルから相対importをたどって届くファイル全部（node_modules は対象外）。 */
function collectReachable(entries) {
  const seen = new Set();
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const content = fs.readFileSync(file, "utf8");
    IMPORT_RE.lastIndex = 0;
    let m;
    while ((m = IMPORT_RE.exec(content)) !== null) {
      const next = resolveLocal(file, m[1]);
      if (next && !next.includes(`${path.sep}node_modules${path.sep}`) && !seen.has(next)) stack.push(next);
    }
  }
  return seen;
}

let violations = [];

const entries = [];
for (const dir of TARGET_DIRS) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  entries.push(...walk(abs));
}
for (const file of collectReachable(entries)) {
  // テストはランタイムで読まれないので対象外
  if (/\.test\.tsx?$/.test(file) || file.includes(`${path.sep}__tests__${path.sep}`)) continue;
  const content = fs.readFileSync(file, "utf8");
  for (const v of findViolations(content)) {
    violations.push({ file: path.relative(ROOT, file), ...v });
  }
}

// ★2026-12-28: 逆向きの見張り。Metro（Web・アプリのバンドル）は metro.config.cjs の isProjectSource に
//   書いたディレクトリの下でしか ".js" を ".ts" に読み替えない。範囲外で ".js" 付き import を書くと
//   Vercel のビルドが「Unable to resolve module」で落ちる（#333 で shared/ に .js を付けて本番デプロイが落ちた）。
const NOT_BUNDLED = new Set(["server", "api", "scripts", "drizzle", "__tests__", "node_modules", "dist"]);
const JS_IMPORT_RE = /from\s+["']\.\.?\/[^"']+\.js["']/;
function metroDirs() {
  const src = fs.readFileSync(path.join(ROOT, "metro.config.cjs"), "utf8");
  const m = src.match(/\[\/\\\\\]\(([a-z|]+)\)\[\/\\\\\]\/\.test\(origin\)/);
  if (!m) {
    console.error("[check-esm-imports] metro.config.cjs の isProjectSource の正規表現が見つからない");
    process.exit(1);
  }
  return new Set(m[1].split("|"));
}
const bundledDirs = metroDirs();
const outsideMetro = [];
for (const top of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (!top.isDirectory() || NOT_BUNDLED.has(top.name) || top.name.startsWith(".")) continue;
  for (const file of walk(path.join(ROOT, top.name))) {
    if (/\.test\.tsx?$/.test(file) || file.includes(`${path.sep}node_modules${path.sep}`)) continue;
    if (!JS_IMPORT_RE.test(fs.readFileSync(file, "utf8"))) continue;
    const segs = path.relative(ROOT, file).split(path.sep);
    if (!segs.slice(0, -1).some((seg) => bundledDirs.has(seg))) outsideMetro.push(segs.join("/"));
  }
}
if (outsideMetro.length > 0) {
  console.error(`[check-esm-imports] Metro が ".js" を読み替えない場所で ".js" 付き import を使っています（${outsideMetro.length}件）:`);
  for (const f of outsideMetro) console.error(`  ${f}`);
  console.error("\nmetro.config.cjs の isProjectSource のディレクトリ一覧に足してください（Web・アプリのビルドが落ちます）。");
  process.exit(1);
}

if (violations.length > 0) {
  console.error(`[check-esm-imports] 拡張子省略の相対importが${violations.length}件見つかりました:`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  "${v.spec}"`);
  }
  console.error(
    "\nVercel FunctionsのESM実行環境ではこれらは解決に失敗します。" +
      '".js" 拡張子を明記してください（例: "./foo" → "./foo.js"）。',
  );
  process.exit(1);
}

console.log("[check-esm-imports] OK: server/・api/・modules/と、そこからたどれるファイルに拡張子省略importはありません");
