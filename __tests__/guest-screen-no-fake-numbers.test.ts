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
 *   2. キャラ（りんく・こん太・たぬ姉）は消さずに「キャラの見本」と明記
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
      expect(src, file).not.toMatch(/@konta_tabi|@tanunee_ch/);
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

  // ★2026-12-23 20:07 JST りんく: 見本はゆっくり3人（実在の @yukkurilink・@yukkurikonta・@yukkuritanunee）だけ、
  //   【デモ】を付け、本物の人数や順位に混ぜない。名前・@ID は lib/x/person-link.ts の demoPersonCard から取る。
  it("見本はゆっくり3人の demoPersonCard で出し、【デモ】と明記する", () => {
    const src = read(GUEST);
    expect(src).toContain("demoPersonCard(t.id)");
    for (const id of ['id: "rinku"', 'id: "konta"', 'id: "tanunee"']) expect(src).toContain(id);
    expect(src).toContain("【デモ】");
    expect(src).toContain("人数には入っていません");
  });

  it("見本の絵の @ID は実在のゆっくりりんく（@kimitolink を付けない）", () => {
    for (const file of [GUEST, PREVIEWS]) {
      const src = read(file);
      expect(src, file).not.toMatch(/@kimitolink/);
    }
  });
});
