import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(path.join(__dirname, "..", p), "utf8");

// 2026-12-29 試用版 1.0.7 の実機スクショで見つかった2件
describe("さがす: 読み込み中と件数の印", () => {
  it("人の一覧が読み込み中のとき、見出しの下を空けずに読み込み中と出す", () => {
    const src = read("components/zukan/creator-search-panel.tsx");
    expect(src).toMatch(/creators\.length === 0 && isFetching \?/);
    expect(src).toContain("zukan-creator-search-loading");
  });

  it("件数の印があるマスは右どなりのマスより上に重ねる（端が欠けない）", () => {
    const src = read("components/organisms/japan-block-map.tsx");
    expect(src).toMatch(/encounterCount > 0 \? styles\.cellWithBadge/);
    expect(src).toMatch(/cellWithBadge:\s*\{\s*zIndex:\s*1/);
  });
});

describe("地図の印と出典が読める（precision-tile-map）", () => {
  const src = read("components/organisms/precision-tile-map.tsx");
  const block = (name: string) => src.slice(src.indexOf(`  ${name}: {`), src.indexOf("},", src.indexOf(`  ${name}: {`)));

  it("拡大の目安（白い印・白い文字）は濃い地に置く", () => {
    expect(block("zoomBadge")).not.toMatch(/color\.surface|color\.bg|255,\s*255,\s*255/);
  });

  it("出典は白地に白文字にしない", () => {
    const attr = block("mapAttribution");
    expect(attr).not.toMatch(/color:\s*color\.textWhite/);
  });
});
