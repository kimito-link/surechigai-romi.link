/**
 * 戻す入口(scripts/lib/follow-target.mjs)と原因探しの判定(scripts/bisect-judge.mjs)。
 * 追憶のきらめき follow-target.test.js / bisect-judge の決まりと同じことを確かめる。
 */
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertNotBelowFloor, DB_MIGRATIONS, FOLLOW_FILE, pinFollowTarget, pinVersion, readFollowTarget, resumeFollowTarget } from "../scripts/lib/follow-target.mjs";
import { BAD, GOOD, SKIP, parse, verdictFromTest } from "../scripts/bisect-judge.mjs";

const dirs: string[] = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), "follow-")); dirs.push(d); return d; };
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

describe("戻す入口: 追従先の設定は1か所、普段は main", () => {
  it("DB のマイグレーションの数が DB_MIGRATIONS と同じ(増やしたら REVERT_FLOOR を見直す)", () => {
    expect(readdirSync("drizzle/migrations").filter((f) => f.endsWith(".sql")).length).toBe(DB_MIGRATIONS);
  });
  it("設定ファイルが無ければ main", () => {
    expect(readFollowTarget(tmp())).toEqual({ ref: "main" });
  });
  it("known-good のタグにだけ固定でき、理由が要る", () => {
    expect(pinVersion("known-good/1.0.2-ee2e3e8")).toBe("1.0.2-ee2e3e8");
    expect(() => pinVersion("main")).toThrow(/known-good/);
    expect(() => pinVersion("known-good/1.0.2")).toThrow(/known-good/);
    const d = tmp();
    expect(() => pinFollowTarget(d, "known-good/1.0.2-ee2e3e8", " ")).toThrow(/理由/);
    pinFollowTarget(d, "known-good/1.0.2-ee2e3e8", "地図カードが紺に戻ったので", new Date("2026-12-14T00:00:00Z"));
    expect(readFollowTarget(d)).toEqual({ ref: "known-good/1.0.2-ee2e3e8", version: "1.0.2-ee2e3e8", reason: "地図カードが紺に戻ったので", at: "2026-12-14T00:00:00.000Z" });
    expect(resumeFollowTarget(d)).toEqual({ ref: "main" });
    expect(existsSync(join(d, FOLLOW_FILE))).toBe(false);
  });
  it("下限より前へは固定できない(下限が空なら止めない)", () => {
    const ref = "known-good/1.0.2-ee2e3e8";
    expect(() => assertNotBelowFloor("", ref, () => false)).not.toThrow();
    expect(() => assertNotBelowFloor("known-good/1.0.3-aaaaaaa", ref, () => false)).toThrow(/より前へは戻せません/);
    expect(() => assertNotBelowFloor("known-good/1.0.1-aaaaaaa", ref, () => true)).not.toThrow();
  });
  it("壊れた設定は main 扱いにせず止める(気づかず最新へ進めない)", () => {
    const d = tmp();
    writeFileSync(join(d, FOLLOW_FILE), "{壊れた");
    expect(() => readFollowTarget(d)).toThrow(/読めません/);
    writeFileSync(join(d, FOLLOW_FILE), JSON.stringify({ ref: "v1.0.2" }));
    expect(() => readFollowTarget(d)).toThrow(/known-good/);
  });
  it("リポには固定の設定が入っていない(普段は最新)", () => {
    expect(existsSync(FOLLOW_FILE)).toBe(false);
  });
});

describe("原因探しの判定は 0(良い)/1(悪い)/125(測れない・境界)", () => {
  it("値と試験の結果", () => {
    expect([GOOD, BAD, SKIP]).toEqual([0, 1, 125]);
    expect(verdictFromTest(0)).toBe(GOOD);
    expect(verdictFromTest(1)).toBe(BAD);
    expect(parse(["--test", "__tests__/x.test.ts", "--needs", "lib/x.ts", "--no-install"])).toEqual({ test: "__tests__/x.test.ts", needs: "lib/x.ts", install: false });
  });
});
