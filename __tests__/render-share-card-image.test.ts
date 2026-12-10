import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fetchMapCardImage, renderShareCardImage } from "@/lib/ogp/render-share-card-image";

describe("共有カードの仕様（★変えない。CLAUDE.md「X 共有カード（OGP）の仕様」）", () => {
  it("地図URLが無いときは何も描かない（紺の背景に地名だけの文字カードは作らない）", async () => {
    expect(await renderShareCardImage({ label: "長野県諏訪市" })).toBeNull();
    expect(await renderShareCardImage({ label: "長野県諏訪市", mapImageUrl: null })).toBeNull();
  });

  it("文字カードの描画コード（#00427B の SVG・resvg）が戻っていない", () => {
    const src = readFileSync(join(process.cwd(), "lib/ogp/render-share-card-image.ts"), "utf8");
    expect(src).not.toContain("#00427B");
    expect(src).not.toContain("resvg");
    expect(src).not.toContain("<svg");
  });
});

describe("地図入り共有カード（2026-11-14 地図カードに戻した）", () => {
  async function mapPng(): Promise<Uint8Array> {
    // 地図らしいばらつきのある 1200x630 PNG
    const raw = Buffer.alloc(1200 * 630 * 3);
    for (let i = 0; i < raw.length; i++) raw[i] = (i * 37) % 251;
    return new Uint8Array(await sharp(raw, { raw: { width: 1200, height: 630, channels: 3 } }).png().toBuffer());
  }

  it("/api/og の地図画像を JPEG(300KB 以下)にして使う", async () => {
    const png = await mapPng();
    let calledUrl = "";
    const fakeFetch = (async (url: string) => {
      calledUrl = url;
      return new Response(Buffer.from(png), { status: 200, headers: { "content-type": "image/png" } });
    }) as unknown as typeof fetch;
    const image = await fetchMapCardImage(
      "https://surechigai.kimito.link/api/og?area=x&lat=35.68&lng=139.76",
      fakeFetch,
    );
    expect(calledUrl).toContain("/api/og");
    expect(image).not.toBeNull();
    expect(image!.contentType).toBe("image/jpeg");
    expect(image!.body.byteLength).toBeLessThan(300 * 1024);
  });

  it("地図が取れない・画像でない・サイズ違いなら null（文字カードへ落ちる）", async () => {
    const fail = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchMapCardImage("https://surechigai.kimito.link/api/og", fail)).toBeNull();
    const html = (async () =>
      new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    expect(await fetchMapCardImage("https://surechigai.kimito.link/api/og", html)).toBeNull();
    const small = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).png().toBuffer();
    const tiny = (async () =>
      new Response(Buffer.from(small), { status: 200, headers: { "content-type": "image/png" } })) as unknown as typeof fetch;
    expect(await fetchMapCardImage("https://surechigai.kimito.link/api/og", tiny)).toBeNull();
    expect(await fetchMapCardImage("http://example.com/x.png", fail)).toBeNull();
  });

  // 2026-12-10 岡谷市 /s/Q9VswXtd5Thn: タイルが間に合わず夜景（紺）が凍結された
  it("/api/og が夜景（x-og-map: 0）を返したら凍結せず、別URLで描き直させて地図を使う", async () => {
    const png = await mapPng();
    const urls: string[] = [];
    const fakeFetch = (async (url: string) => {
      urls.push(url);
      const night = urls.length === 1;
      return new Response(Buffer.from(png), {
        status: 200,
        headers: { "content-type": "image/png", "x-og-map": night ? "0" : "1" },
      });
    }) as unknown as typeof fetch;
    const image = await fetchMapCardImage(
      "https://surechigai.kimito.link/api/og?area=x&lat=36.07671&lng=138.06212",
      fakeFetch,
    );
    expect(image).not.toBeNull();
    expect(urls).toHaveLength(2);
    expect(urls[1]).not.toBe(urls[0]);
  });

  it("夜景しか返らなければ null（紺のカードは作らない）", async () => {
    const png = await mapPng();
    const night = (async () =>
      new Response(Buffer.from(png), {
        status: 200,
        headers: { "content-type": "image/png", "x-og-map": "0" },
      })) as unknown as typeof fetch;
    expect(
      await fetchMapCardImage("https://surechigai.kimito.link/api/og?lat=1&lng=1", night),
    ).toBeNull();
  });
});
