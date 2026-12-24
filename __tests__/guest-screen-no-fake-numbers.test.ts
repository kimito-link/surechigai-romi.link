/**
 * 未ログインのトップ画面に「固定の見せ数字」と「架空の @ハンドル」を戻さない。
 *
 * ★2026-12-05 に必要になった理由:
 * X のシェアカードを押した人が最初に見るトップのゲスト画面に、
 * 「いま 37人が足あと公開中」「東京都 18人」「48 pt · 19県」「人気の興味タグ 42%」や
 * 架空の @konta_tabi / @tanunee_ch が、見本の表記なしで実データのように出ていた。
 * 偽の数字・偽の実績は使わない方針（景品表示法の優良誤認・他人のハンドル名の無断使用のおそれ）。
 *
 * 守ること:
 *   1. 人数・県の順位は zukan.activePrefectures の実データだけ（tRPC ゲートつき）
 *   2. 見本の人はゆっくり3人（実在の @yukkurilink・@yukkurikonta・@yukkuritanunee）で【デモ】と明記
 *      （2026-12-23 りんく「存在しない人や、架空の @ID を出さない」「見本には【デモ】と付け、本物の人数や順位には混ぜない」）
 *   3. 架空ハンドル・固定の人数/点数/割合のリテラルを置かない
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

const GUEST = "components/post/post-guest-screen.tsx";
const PREVIEWS = "components/organisms/one-tap-guest-previews.tsx";

describe("ゲスト画面に偽の数字を出さない", () => {
  it("架空の @ハンドルが無い", () => {
    for (const file of [GUEST, PREVIEWS]) {
      const src = read(file);
      expect(src, file).not.toMatch(/@konta_tabi|@tanunee_ch|@kimitolink/);
      // 画面に出す @ID は実在のゆっくり3人だけ
      const shown = [...src.matchAll(/(?:>|【デモ】)\s*@([A-Za-z0-9_]{1,15})/g)].map((m) => m[1]);
      for (const h of shown) expect(["yukkurilink", "yukkurikonta", "yukkuritanunee"], file).toContain(h);
    }
  });

  it("固定の人数・点数・割合のリテラルが無い", () => {
    const src = read(GUEST);
    expect(src).not.toMatch(/totalPeople=\{\d+\}/);
    expect(src).not.toMatch(/peopleCount:\s*\d+/);
    expect(src).not.toMatch(/"\d+\s*pt/);
    expect(src).not.toMatch(/val:\s*"\d+(回|%)"/);
  });

  it("人数は公開クエリの実データで、tRPC ゲートを通す", () => {
    const src = read(GUEST);
    expect(src).toContain("trpc.zukan.activePrefectures.useQuery");
    expect(src).toContain("useTrpcReady()");
  });

  it("見本はゆっくり3人（実在の @ID）で、【デモ】と明記する", () => {
    const src = read(GUEST);
    for (const name of ["ゆっくりりんく", "こん太", "たぬ姉"]) expect(src).toContain(name);
    for (const h of ["yukkurilink", "yukkurikonta", "yukkuritanunee"]) expect(src).toContain(`handle: "${h}"`);
    expect(src).toContain("【デモ】");
  });
});
