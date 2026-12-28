#!/usr/bin/env node
// sitemap.xml の <url> のうち <lastmod> が無いものに、ビルドした日（日本時間）を足す。
//
// なぜ要るか: IndexNow の週1送信（scripts/indexnow-submit.mjs --days 8）は lastmod で「最近変わったページ」を選ぶ。
//   lastmod が無いと1件も送られない。ページごとの本当の更新日を出せないサイトでは、ビルド日を入れる
//   （デプロイした週は全ページを送る。ページ数が少ないので害は小さい）。
// 出どころ: web-ios-android templates/scripts/sitemap-lastmod.mjs（正本）。ここはコピー。
// 使い方: ビルドの最後に  node scripts/sitemap-lastmod.mjs <出力先の sitemap.xml> [...]
//   既に lastmod がある <url> はそのまま。ファイルが無ければ止める（ビルド先を間違えたことに気づくため）。
import { readFileSync, writeFileSync } from "node:fs";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("sitemap-lastmod: sitemap.xml のパスを渡してください");
  process.exit(2);
}
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let failed = false;
for (const f of files) {
  let src;
  try {
    src = readFileSync(f, "utf8");
  } catch {
    console.error(`sitemap-lastmod: ${f} が読めない`);
    failed = true;
    continue;
  }
  let added = 0;
  const out = src.replace(/<url>([\s\S]*?)<\/url>/g, (whole, inner) => {
    if (/<lastmod>/.test(inner)) return whole;
    added++;
    return whole.replace(/(<loc>[\s\S]*?<\/loc>)/, `$1<lastmod>${today}</lastmod>`);
  });
  writeFileSync(f, out);
  console.log(`sitemap-lastmod: ${f} に ${added} 件足した（${today}）`);
}
process.exit(failed ? 1 : 0);
