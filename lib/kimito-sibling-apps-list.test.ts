import { describe, expect, it } from "vitest";
import { resolveKimitoSiblingApps } from "./kimito-sibling-apps-list";

// 名簿の中身は本家 shared/kimito-hub/kimito-sibling-apps.test.ts が app.config.json と突き合わせる。
// ここでは、すれ違ひから見た並びと行き先だけを見る。
describe("kimito.link のほかのアプリ（すれ違ひから）", () => {
  it("自分は並べない", () => {
    expect(resolveKimitoSiblingApps("surechigai", "ios").map((a) => a.key)).toEqual(["kimito", "exosome", "doin", "voice"]);
  });
  it("iOS アプリでは App Store だけ、Android アプリでは Google Play だけ", () => {
    for (const a of resolveKimitoSiblingApps("surechigai", "ios")) expect(a.href).toMatch(/^https:\/\/apps\.apple\.com\//);
    for (const a of resolveKimitoSiblingApps("surechigai", "android")) expect(a.href).toMatch(/^https:\/\/play\.google\.com\//);
  });
});

describe("ほかのアプリのアイコンが CSP で止められない", () => {
  it("vercel.json の img-src が全アプリのアイコンのホストを許す", async () => {
    const { readFileSync } = await import("node:fs");
    const { KIMITO_SIBLING_APPS } = await import("./kimito-sibling-apps-list");
    const imgSrc = /img-src[^;]*/.exec(readFileSync("vercel.json", "utf8"))?.[0] ?? "";
    for (const a of KIMITO_SIBLING_APPS) {
      const host = new URL(a.iconUrl).host;
      const ok =
        imgSrc.includes(`https://${host}`) ||
        (host.endsWith(".kimito.link") && imgSrc.includes("https://*.kimito.link"));
      expect(ok, host).toBe(true);
    }
  });
});
