/**
 * メニューの項目は、アイコンと文字を横に並べる（2026-12-29 moto g64y の 1.0.6 で、
 * 「みんなの居場所・訪問申告・道の状況・会場のいま・忘れ物さがし」のアイコンが文字の上に出ていた）。
 *
 * 原因: expo-router の <Link asChild> はネイティブで、子の Pressable の「関数の style」を落とす。
 * 関数の style に置いた flexDirection: "row" が消えて縦に並んだ。横並びは中の View に置く。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(process.cwd(), "components/organisms/global-menu.tsx"), "utf8");

describe("メニュー項目の横並び", () => {
  it("Link asChild の中の項目は、横並びを関数の style ではなく中の View に持つ", () => {
    const start = src.indexOf("const renderMenuLink");
    const body = src.slice(start, src.indexOf("\n  );", start));
    expect(body).toContain("<Link");
    expect(body).toContain("asChild");
    const pressableStyle = body.slice(body.indexOf("style={({ pressed })"), body.indexOf(">", body.indexOf("style={({ pressed })") + 30));
    expect(pressableStyle).not.toContain("flexDirection");
    expect(body).toMatch(/<View style=\{\{ flexDirection: "row", alignItems: "center"/);
  });
});
