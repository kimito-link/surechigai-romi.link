#!/usr/bin/env bash
# Vercel 本番ビルド。Metro の古いトランスフォームキャッシュ（import.meta 変換前の
# @clerk/shared 等）を必ず破棄してからクリーンビルドする（--clear）。
set -euo pipefail

export EXPO_PUBLIC_BUILD_SHA="${VERCEL_GIT_COMMIT_SHA:-local}"

rm -rf node_modules/.cache dist .expo "${TMPDIR:-/tmp}"/metro-* /tmp/metro-* 2>/dev/null || true

# @clerk の import.meta を物理除去（postinstall が走らない場合の保険）。
node scripts/strip-import-meta.cjs || true

# ブランドアイコンを先に生成（expo export が web.favicon を参照）
python -m pip install --quiet Pillow && python scripts/sync-brand-icons.py

# web.css は「Metro が実際に読む」react-native-css-interop の .cache に置く。
# 依存更新で nativewind が別版を node_modules/nativewind/node_modules/ に持つと、
# 直下にだけ置いた web.css が見つからずビルドが止まる（2026-12-05 #138 の後で本番デプロイが失敗）。
# 直下と nativewind から解決した先の両方を数え上げて、全部に置く。
CSS_INTEROP_DIRS=$(node -e '
const path = require("path");
const dirs = new Set();
const add = (from) => { try { dirs.add(path.dirname(require.resolve("react-native-css-interop/package.json", { paths: [from] }))); } catch {} };
add(process.cwd());
try { add(path.dirname(require.resolve("nativewind/package.json"))); } catch {}
console.log([...dirs].join("\n"));
')
[ -n "$CSS_INTEROP_DIRS" ] || { echo "react-native-css-interop が見つからない" >&2; exit 1; }
FIRST_CSS=""
while IFS= read -r d; do
  mkdir -p "$d/.cache"
  if [ -z "$FIRST_CSS" ]; then
    npx tailwindcss -i ./global.css -o "$d/.cache/web.css"
    FIRST_CSS="$d/.cache/web.css"
  else
    cp "$FIRST_CSS" "$d/.cache/web.css"
  fi
  echo "web.css -> $d/.cache/web.css"
done <<< "$CSS_INTEROP_DIRS"

pnpm build
npx expo export -p web --clear

# entry スクリプトに版数クエリを付け、古い immutable キャッシュを確実に破棄する。
node scripts/bust-entry-cache.cjs || true

# Service Worker の CACHE_VERSION を commitSha で埋め込む。
node scripts/inject-sw-version.cjs || true

# expo export 後に public の favicon 等で dist を上書き + HTML に ?v= 付与
node scripts/sync-brand-to-dist.cjs

# Vercel の 404 ページを用意する。これが無いと存在しないアセットに index.html が
# HTTP 200 で返り、古いJSチャンクを要求した端末が「Loading module failed」で固まる。
node scripts/emit-404.cjs

# LP（public/lp）を dist に同期 — surechigai-romi.link/lp/ で静的配信
if [ -d public/lp ]; then
  mkdir -p dist/lp
  cp -a public/lp/. dist/lp/
fi

# sitemap の <lastmod> を各ページの元ファイルを最後に変えたコミットの日にする（IndexNow の週1送信が本当に変わったページだけ送るように）。
# 対応表は sitemap-sources.json。git の履歴が要るので deploy-vercel.yml・rollback-rehearsal.yml の checkout は fetch-depth: 0。
# 日付が出せないときは止める（ビルド日に黙って戻さない。Issue web-ios-android#574）
node scripts/sitemap-lastmod.mjs --sources sitemap-sources.json dist/sitemap.xml
