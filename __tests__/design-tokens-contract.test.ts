import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { meetsWcagAA } from "@/lib/contrast/wcag-ratio";
import { color, palette, spacing, touchTarget, typographyScale } from "@/theme/tokens";
import { typography } from "@/theme/tokens/layout";

function read(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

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
    expect(typographyScale.lg).toBe(18);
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

  it("locks the small checkin and home fixes to the token contract", () => {
    const checkin = read("components/checkin/checkin-authenticated-screen.tsx");
    expect(checkin).toMatch(/accuracyHint:\s*\{[^}]*color:\s*color\.warningText[^}]*fontSize:\s*12/s);
    expect(checkin).toMatch(/pausedText:\s*\{[^}]*color:\s*color\.warningText/s);
    expect(checkin).not.toMatch(/accuracyHint:\s*\{[^}]*fontSize:\s*11/s);

    const search = read("components/post/oshi-search-entry.tsx");
    expect(search).toMatch(/submit:\s*\{[^}]*minHeight:\s*44/s);

    const nearby = read("components/nearby/nearby-presence-screen.tsx");
    expect(nearby).toMatch(/chip:\s*\{[^}]*minHeight:\s*44/s);
    expect(nearby).toMatch(/iconButton:\s*\{[^}]*width:\s*44[^}]*height:\s*44/s);
  });

  it("locks the small fixes on screens that landed after the first pass", () => {
    const presence = read("components/mypage/presence-status-card.tsx");
    expect(presence).toMatch(/primaryButton:\s*\{[^}]*minHeight:\s*44/s);
    expect(presence).toMatch(/secondaryButton:\s*\{[^}]*minHeight:\s*44/s);

    const zukan = read("components/zukan/zukan-authenticated-screen.tsx");
    expect(zukan).toMatch(/summaryLabel:\s*\{[^}]*fontSize:\s*12/s);
    expect(zukan).not.toMatch(/summaryLabel:\s*\{[^}]*fontSize:\s*10/s);

    const search = read("components/zukan/creator-search-panel.tsx");
    expect(search).toMatch(/personHandle:\s*\{[^}]*fontSize:\s*12/s);
    expect(search).toMatch(/chip:\s*\{[^}]*minHeight:\s*44/s);

    const map = read("components/organisms/precision-tile-map.tsx");
    expect(map).toMatch(/mapAttribution:\s*\{[^}]*fontSize:\s*12/s);
    expect(map).toMatch(/zoomButton:\s*\{[^}]*width:\s*44[^}]*height:\s*44/s);

    const badge = read("components/organisms/japan-block-map.tsx");
    expect(badge).toMatch(/badgeText:\s*\{[^}]*fontSize:\s*12/s);
  });
});
