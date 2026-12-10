/**
 * ★2026-12-10 りんくさん指摘: 足あとが1件も無いアカウントのマイページで、シェア見本が
 *   紺の日本地図＋「日本のどこか」（/og-default.png、旧コピー）になっていた（変えてはいけない OGP 仕様の違反、CLAUDE.md ディレクティブ 0.7）。
 *   足あとが無いときは X に出さず、記録へ案内する。その経路が消えたら落とす。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("足あとが無いときは紺の既定画像でシェアしない", () => {
  it("createShareCard が hasLocation を返す", () => {
    expect(read("server/routers/ogp.ts")).toMatch(/return \{ \.\.\.card, hasLocation \}/);
  });
  it("プレビューは no-location で記録へ案内する", () => {
    expect(read("hooks/use-prefetched-share-card.ts")).toMatch(/res\.hasLocation === false[\s\S]{0,80}no-location/);
    const view = read("components/share/x-share-preview.tsx");
    expect(view).toMatch(/preview\.status === "no-location"/);
    expect(view).toMatch(/toCheckinTab/);
  });
  it("マイページのシェアは足あとが無ければ X を開かない", () => {
    expect(read("components/mypage/mypage-authenticated-screen.tsx")).toMatch(
      /res\.hasLocation === false[\s\S]{0,200}closePreparedSharePopup[\s\S]{0,300}return;/,
    );
  });
});
