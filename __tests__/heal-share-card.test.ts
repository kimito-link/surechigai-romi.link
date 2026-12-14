/**
 * 紺のまま凍結された古いカードを地図で凍結し直す（lib/ogp/heal-share-card.ts）。2026-12-14。
 * 画素の見分けは計器（scripts/measure-ogp.mjs）と同じ答えになること。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardKindOf, cardPixelFractions, classifyCardPixels } from "../lib/ogp/card-kind";
import {
  HEAL_CARDS_CREATED_BEFORE,
  healOgUrl,
  healShareCard,
  shareCardImageUrlFor,
  type HealDeps,
} from "../lib/ogp/heal-share-card";
import { footprintMatchesCard } from "../server/db/share-cards";
// @ts-ignore -- .mjs の計器（型なし）
import { classifyPixels, pixelFractions } from "../scripts/measure-ogp.mjs";

const OLD = new Date("2026-12-01T03:00:00Z");
const NEW = new Date("2026-12-12T03:00:00Z");
const FP = {
  area: "諏訪市",
  prefecture: "長野県",
  address: "長野県諏訪市高島1丁目",
  lat: 36.0391,
  lng: 138.1142,
  recordedAt: new Date("2026-12-01T02:59:00Z"),
};
const MAP = { body: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" as const };

function deps(over: Partial<HealDeps> = {}) {
  const saved: Array<[string, string]> = [];
  const d: HealDeps = {
    kindOf: async () => "navy-text",
    footprint: async () => FP,
    renderMap: async () => MAP,
    upload: async (id) => `https://blob.example/share-cards/${id}-r1.jpg`,
    saveImageUrl: async (id, url) => {
      saved.push([id, url]);
    },
    ...over,
  };
  return { d, saved };
}

describe("画素の見分け（計器と同じ）", () => {
  it("紺の文字カード・夜景・地図を計器と同じに分ける", async () => {
    for (const f of [
      { bright: 0.47, navy: 0, dark: 0.004 },
      { bright: 0.05, navy: 0.92, dark: 0.3 },
      { bright: 0.02, navy: 0.01, dark: 0.87 },
    ]) {
      expect(classifyCardPixels(f)).toBe(classifyPixels(f));
    }
  });

  it("実物: 都道府県の旧予備画像(紺の文字カード)の割合が計器と一致する", async () => {
    // 差し替え前の紺の文字カードと同じ色(#00427B)の画像を作って確かめる
    const sharp = (await import("sharp")).default;
    const navy = await sharp({
      create: { width: 1200, height: 630, channels: 3, background: { r: 0x00, g: 0x42, b: 0x7b } },
    })
      .jpeg()
      .toBuffer();
    const ours = await cardPixelFractions(navy);
    const theirs = await pixelFractions(navy);
    expect(ours).toEqual(theirs);
    expect(await cardKindOf(navy)).toBe("navy-text");
  });

  it("差し替えた og-default.png は夜景(地図ではない既定画像)として見分けられる", async () => {
    const png = readFileSync("public/og-default.png");
    expect(await cardKindOf(png)).toBe("night");
  });

  it("読めない画像は null（今の画像のまま）", async () => {
    expect(await cardKindOf(new Uint8Array([0, 1, 2]))).toBeNull();
  });
});

describe("凍結し直す", () => {
  it("12-10 以前の紺のカードは、作った時点の足あとで地図を描いて置き換える", async () => {
    const { d, saved } = deps();
    const r = await healShareCard({ id: "YgK3MvrGsXcz", createdAt: OLD }, new Uint8Array(), d);
    expect(r.action).toBe("healed");
    expect(saved).toEqual([["YgK3MvrGsXcz", "https://blob.example/share-cards/YgK3MvrGsXcz-r1.jpg"]]);
  });

  it("夜景で凍結されたカードも置き換える", async () => {
    const { d } = deps({ kindOf: async () => "night" });
    const r = await healShareCard({ id: "Q9VswXtd5Thn", createdAt: OLD }, new Uint8Array(), d);
    expect(r.action).toBe("healed");
  });

  it("地図カードはそのまま・新しいカードは画素も見ない", async () => {
    const map = deps({ kindOf: async () => "map" });
    expect((await healShareCard({ id: "a", createdAt: OLD }, new Uint8Array(), map.d)).action).toBe("keep");
    let looked = false;
    const fresh = deps({
      kindOf: async () => {
        looked = true;
        return "navy-text";
      },
    });
    expect((await healShareCard({ id: "b", createdAt: NEW }, new Uint8Array(), fresh.d)).action).toBe("keep");
    expect(looked).toBe(false);
  });

  it("足あとが無い・地名と合わないときは別の場所を描かない（今の画像のまま）", async () => {
    let drew = false;
    const { d } = deps({
      footprint: async () => null,
      renderMap: async () => {
        drew = true;
        return MAP;
      },
    });
    expect((await healShareCard({ id: "c", createdAt: OLD }, new Uint8Array(), d)).action).toBe("keep");
    expect(drew).toBe(false);
    expect(footprintMatchesCard("長野県諏訪市", "諏訪市")).toBe(true);
    expect(footprintMatchesCard("長野県岡谷市", "諏訪市")).toBe(false);
    expect(footprintMatchesCard(null, "諏訪市")).toBe(false);
  });

  it("地図が間に合わなければ紺ではなく /api/og の地図そのものへ送る", async () => {
    const { d, saved } = deps({ renderMap: async () => null });
    const r = await healShareCard({ id: "d", createdAt: OLD }, new Uint8Array(), d);
    expect(r).toEqual({ action: "redirect", ogUrl: healOgUrl(FP) });
    expect(saved).toEqual([]);
  });

  it("保存に失敗しても描けた地図は返す", async () => {
    const { d, saved } = deps({ upload: async () => null });
    const r = await healShareCard({ id: "e", createdAt: OLD }, new Uint8Array(), d);
    expect(r.action).toBe("healed");
    expect(saved).toEqual([]);
  });

  it("描く地図は正確な座標のまま（丸めない）", () => {
    const url = new URL(healOgUrl(FP));
    expect(url.pathname).toBe("/api/og");
    expect(url.searchParams.get("lat")).toBe("36.0391");
    expect(url.searchParams.get("lng")).toBe("138.1142");
    expect(url.searchParams.get("zoom")).toBe("14");
    expect(url.searchParams.get("area")).toBe("諏訪市");
  });

  it("og:image は古いカードだけ r=1 を付けて X に取り直させる", () => {
    expect(shareCardImageUrlFor("abc", OLD)).toBe("https://surechigai.kimito.link/api/s/abc?img=1&r=1");
    expect(shareCardImageUrlFor("abc", NEW)).toBe("https://surechigai.kimito.link/api/s/abc?img=1");
    expect(HEAL_CARDS_CREATED_BEFORE.toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });
});
