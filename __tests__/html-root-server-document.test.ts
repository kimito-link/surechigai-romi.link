/**
 * Expo SDK 58（expo-router 58）で書き出しの HTML が黙って崩れないこと（2026-12-21）。
 *
 * どれも型もビルドも通るのに、書き出した HTML だけが壊れる種類のもの。main（Expo 54）と同じ手順
 * （scripts/vercel-build.sh）で書き出して見比べて見つけた。動員ちゃれんじ #147 と同じ直し方。
 * 1. +html.tsx が useServerDocumentContext() の headNodes / bodyNodes を差し込まないと、
 *    HTML に CSS の <link> も JS の <script> も入らない（index.html の stylesheet 0 件・script 1 件）。
 * 2. 画面の <Head>（react-helmet-async）が HTML に入らなくなり、32 ページから
 *    ページ名・canonical・og:url・manifest・アイコンが消えた。+html.tsx が Root の pathname から焼く。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const src = readFileSync(join(ROOT, "app", "+html.tsx"), "utf8");
const headSrc = readFileSync(join(ROOT, "components", "brand", "web-document-head.tsx"), "utf8");

describe("app/+html.tsx（expo-router 58 の差し込み口）", () => {
  it("useServerDocumentContext を expo-router/html から読む", () => {
    expect(src).toMatch(/import \{[^}]*useServerDocumentContext[^}]*\} from "expo-router\/html"/);
  });

  it("headNodes を <head> の中に、bodyNodes を <body> の中（children の後）に置く", () => {
    const head = src.slice(src.indexOf("<head>"), src.indexOf("</head>"));
    expect(head).toContain("{headNodes}");
    const body = src.slice(src.indexOf("<body"), src.indexOf("</body>"));
    expect(body).toContain("{bodyNodes}");
    expect(body.indexOf("{children}")).toBeLessThan(body.indexOf("{bodyNodes}"));
  });

  it("html と body に属性を渡す", () => {
    expect(src).toContain("{...htmlAttributes}");
    expect(src).toContain("{...bodyAttributes}");
  });
});

describe("ページ名・canonical などを書き出しの HTML に焼く", () => {
  it("+html.tsx が Root の pathname から webDocumentHeadElements(…, { staticExport: true }) を <head> に出す", () => {
    expect(src).toMatch(/export default function Root\(\{ children, pathname \}/);
    const head = src.slice(src.indexOf("<head>"), src.indexOf("</head>"));
    expect(head).toContain("{webDocumentHeadElements(pathname, { staticExport: true })}");
  });

  it("書き出し時は data-rh=\"true\" を付ける（ブラウザの Helmet が自分の物として置き換え、二重にならない）", () => {
    expect(headSrc).toMatch(/const rh = options\.staticExport \? \{ "data-rh": "true" \} : \{\};/);
    // 出すタグはすべて rh を受け取る（付け忘れたタグはブラウザで二重になる）
    const tags = [...headSrc.matchAll(/<(title|meta|link) key=[^>]*?>/g)].map((m) => m[0]);
    expect(tags.length).toBeGreaterThanOrEqual(10);
    for (const t of tags) expect(t, t).toContain("{...rh}");
  });

  it("ブラウザ側の WebDocumentHead も同じ関数から作る（書き出しと中身がずれない）", () => {
    expect(headSrc).toMatch(/<Head>\{webDocumentHeadElements\(pathname\)\}<\/Head>/);
  });
});
