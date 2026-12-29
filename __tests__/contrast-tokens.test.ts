import { describe, expect, it } from "vitest";
import { contrastRatio, meetsWcagAA } from "@/lib/contrast/wcag-ratio";
import { color } from "@/theme/tokens/semantic";
import { palette } from "@/theme/tokens/palette";

describe("kimito light theme contrast", () => {
  it("textPrimary on kimitoBg meets AA", () => {
    expect(meetsWcagAA(palette.gray900, palette.kimitoBg)).toBe(true);
  });

  it("textMuted on white meets AA", () => {
    expect(meetsWcagAA(palette.gray750, palette.white)).toBe(true);
  });

  it("kimitoInkMuted on kimitoBlueSoft meets AA", () => {
    expect(meetsWcagAA(palette.kimitoInkMuted, palette.kimitoBlueSoft)).toBe(true);
  });

  it("white on kimitoBlue CTA meets AA", () => {
    expect(meetsWcagAA(palette.white, palette.kimitoBlue)).toBe(true);
    expect(contrastRatio(palette.white, palette.kimitoBlue)).toBeGreaterThan(7);
  });

  it("white on twitter blue fails AA (why we avoid it for CTA)", () => {
    expect(meetsWcagAA(palette.white, palette.twitter)).toBe(false);
  });

  it("kimitoOrange accent on kimitoBg meets AA for large text", () => {
    expect(meetsWcagAA(palette.kimitoOrange, palette.kimitoBg, true)).toBe(true);
  });

  it("warning purple fails AA as small text on kimitoBg", () => {
    expect(meetsWcagAA(palette.yellow500, palette.kimitoBg)).toBe(false);
  });

  it("purple600 warning text meets AA on kimitoBg", () => {
    expect(meetsWcagAA(palette.purple600, palette.kimitoBg)).toBe(true);
  });

  it("warning is for surfaces and warningText is for small copy", () => {
    expect(color.warning).toBe(palette.yellow500);
    expect(color.warningText).toBe(palette.purple600);
    expect(meetsWcagAA(color.warning, palette.kimitoBg)).toBe(false);
    expect(meetsWcagAA(color.warningText, palette.kimitoBg)).toBe(true);
  });

  it("header account id and live badge text meet AA on their grounds", () => {
    expect(meetsWcagAA(palette.gray750, palette.white)).toBe(true);
    expect(meetsWcagAA(palette.kimitoOrangeText, palette.white)).toBe(true);
    expect(meetsWcagAA(palette.white, palette.red600)).toBe(true);
    expect(meetsWcagAA(palette.kimitoNavInactive, palette.kimitoBlueSoft)).toBe(false);
    expect(meetsWcagAA(color.textMuted, palette.white)).toBe(true);
  });
});
