/**
 * 2027-01-01 の実画面で見つけた2件を固定する。
 *   1. 「道の状況を地図で見る」の枠が、隣の「みんなの居場所」より横にはみ出す（Web・Android）
 *   2. 広い幅の Web で、ヘッダーのアカウント欄が幅 0 に縮み「kimito.link」が「mito.link」に欠ける
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8").replace(/\r\n/g, "\n");
const block = (src: string, name: string) => src.match(new RegExp(`\\n  ${name}: \\{([\\s\\S]*?)\\n  \\},`))?.[1] ?? "";

describe("ホームの道の状況の枠", () => {
  const view = read("components/post/post-screen-view.tsx");
  const styles = read("components/post/post-screen-styles.ts");

  it("ログイン後のホームでは、すべて余白つきで置く", () => {
    const all = view.match(/<HomeRoadEntry\b[^>]*>/g) ?? [];
    expect(all.length).toBeGreaterThan(0);
    for (const tag of all) expect(tag).toContain("styles.roadEntryInset");
  });

  it("左右の余白が隣のカードと同じで、幅 100% を打ち消している", () => {
    const margin = (name: string) => block(styles, name).match(/marginHorizontal: (\d+)/)?.[1];
    expect(margin("roadEntryInset")).toBeDefined();
    expect(margin("roadEntryInset")).toBe(margin("nearbyEntry"));
    expect(block(styles, "roadEntryInset")).toContain('width: "auto"');
  });
});

describe("広い幅のヘッダーのアカウント欄", () => {
  const header = read("components/organisms/app-header.tsx");

  it("中身の幅を基準にし、アイコンより狭くならない", () => {
    const wide = block(header, "focusAccountWide");
    expect(wide).toContain('flexBasis: "auto"');
    expect(wide).toContain("minWidth: touchTarget.minSize");
    expect(wide).not.toMatch(/\bflex: /);
    expect(block(header, "focusAccount")).not.toMatch(/\bflex: |minWidth: 0/);
  });
});
