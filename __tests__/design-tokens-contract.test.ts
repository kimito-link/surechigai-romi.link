import { describe, expect, it } from "vitest";
import { meetsWcagAA } from "@/lib/contrast/wcag-ratio";
import { color, palette, spacing, touchTarget, typographyScale } from "@/theme/tokens";
import { typography } from "@/theme/tokens/layout";

describe("design tokens contract", () => {
  it("keeps the existing 8px spacing scale and half-steps", () => {
    expect(spacing).toEqual({
      xs: 4,
      sm: 8,
      md: 12,
      lg: 16,
      xl: 24,
      "2xl": 32,
      "3xl": 48,
      "4xl": 64,
    });
  });

  it("keeps Apple HIG touch target 44 and spacing 8", () => {
    expect(touchTarget.minSize).toBe(44);
    expect(touchTarget.minSpacing).toBe(8);
  });

  it("aligns typographyScale with DESIGN.md roles and layout fontSize", () => {
    expect(typographyScale.meta).toBe(12);
    expect(typographyScale.body).toBe(14);
    expect(typographyScale.title).toBe(16);
    expect(typographyScale.section).toBe(typography.fontSize.xl);
    expect(typographyScale.screen).toBe(typography.fontSize["2xl"]);
    expect(typographyScale.hero).toBe(typography.fontSize["3xl"]);
    expect(typographyScale.maxHero).toBe(typography.fontSize["4xl"]);
  });

  it("keeps kimito brand colors", () => {
    expect(palette.kimitoBlue).toBe("#00427B");
    expect(palette.kimitoOrange).toBe("#DD6500");
    expect(palette.kimitoBg).toBe("#F0F4F8");
  });

  it("warningText meets AA on kimito light surfaces", () => {
    expect(meetsWcagAA(color.warningText, palette.kimitoBg)).toBe(true);
    expect(meetsWcagAA(color.warningText, palette.white)).toBe(true);
    expect(meetsWcagAA(color.warningText, palette.kimitoBlueSoft)).toBe(true);
  });
});
