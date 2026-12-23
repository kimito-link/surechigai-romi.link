/**
 * 忘れ物さがし（2026-12-23）の契約を固定する。
 *
 * 守ること:
 *   1. 範囲内の足あとを新しい順に並べる（「今日」は日本時間の0時から）
 *   2. 90分以上空いた所は「記録がない」と知らせる
 *   3. X の下書きは本文だけ忘れ物向け。駅か交番に届けてもらう文で、直接の受け渡しを頼まない
 *   4. 「ここで落としました」は選んだ足あとで地図カードを作る。見つからなければ最新の場所に落とさない
 *   5. 「見た」の印は7日で消える
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  LOST_HASHTAG,
  buildLostShareText,
  directionsUrl,
  durationLabel,
  gapBeforeOlder,
  jstStartOfDay,
  lostTimeLabel,
  nearbySearchUrl,
  pickLostCandidates,
} from "@/modules/encounter/core/lost-item";
import { pruneSeen } from "@/lib/lost-item-seen";

// 2026-12-23 12:00 JST
const NOW = Date.parse("2026-12-23T03:00:00Z");
const fp = (id: number, iso: string) => ({ id, lat: 35.68, lng: 139.76, recordedAt: iso });

describe("jstStartOfDay", () => {
  it("日本時間の0時（前日15:00 UTC）を返す", () => {
    expect(new Date(jstStartOfDay(NOW)).toISOString()).toBe("2026-12-22T15:00:00.000Z");
    // UTC ではまだ前日でも、日本時間で日付が変わっていれば今日
    expect(new Date(jstStartOfDay(Date.parse("2026-12-22T16:00:00Z"))).toISOString()).toBe(
      "2026-12-22T15:00:00.000Z",
    );
  });
});

describe("pickLostCandidates", () => {
  const list = [
    fp(1, "2026-12-22T14:30:00Z"), // 12/22 23:30 JST（きのう）
    fp(2, "2026-12-23T00:10:00Z"), // 09:10 JST
    fp(3, "2026-12-23T02:40:00Z"), // 11:40 JST
    fp(4, "2026-12-15T02:40:00Z"), // 8日前
  ];
  it("今日は日本時間0時以降だけを新しい順に", () => {
    expect(pickLostCandidates(list, "today", NOW).map((f) => f.id)).toEqual([3, 2]);
  });
  it("きのうから（48時間）・1週間", () => {
    expect(pickLostCandidates(list, "48h", NOW).map((f) => f.id)).toEqual([3, 2, 1]);
    expect(pickLostCandidates(list, "7d", NOW).map((f) => f.id)).toEqual([3, 2, 1]);
  });
  it("時刻が壊れた足あとは除く", () => {
    expect(pickLostCandidates([fp(9, "nope")], "7d", NOW)).toEqual([]);
  });
});

describe("gapBeforeOlder", () => {
  it("90分以上空いたら空いた時間を返す", () => {
    const sorted = [fp(3, "2026-12-23T02:40:00Z"), fp(2, "2026-12-23T00:10:00Z"), fp(1, "2026-12-22T23:30:00Z")];
    expect(gapBeforeOlder(sorted, 0)).toBe(150 * 60_000);
    expect(gapBeforeOlder(sorted, 1)).toBeNull(); // 40分
    expect(gapBeforeOlder(sorted, 2)).toBeNull(); // いちばん古い
    expect(durationLabel(150 * 60_000)).toBe("2時間30分");
    expect(durationLabel(120 * 60_000)).toBe("2時間");
    expect(durationLabel(45 * 60_000)).toBe("45分");
  });
});

describe("lostTimeLabel", () => {
  it("今日は時刻だけ、それより前は日付つき（日本時間）", () => {
    expect(lostTimeLabel("2026-12-23T02:40:00Z", NOW)).toBe("11:40");
    expect(lostTimeLabel("2026-12-22T14:30:00Z", NOW)).toBe("12/22 23:30");
  });
});

describe("buildLostShareText", () => {
  it("地名つき・駅か交番に届けてもらう文・#すれ違ひ忘れ物", () => {
    const r = buildLostShareText("千代田区");
    expect(r.text.startsWith("千代田区で忘れ物をしました")).toBe(true);
    expect(r.text).toContain("駅か交番に届けて");
    expect(r.text).not.toMatch(/DM|連絡ください|取りに/);
    expect(r.hashtags).toEqual([LOST_HASHTAG, "君斗りんくのすれ違ひ通信"]);
    expect(LOST_HASHTAG).toBe("すれ違ひ忘れ物");
  });
  it("地名が無いときも文になる", () => {
    expect(buildLostShareText(null).text.startsWith("このあたりで忘れ物をしました")).toBe(true);
  });
});

describe("地図アプリへのリンク", () => {
  it("座標は丸めずに小数6桁で渡す", () => {
    expect(nearbySearchUrl("交番", 35.681236, 139.767125)).toBe(
      `https://www.google.com/maps/search/${encodeURIComponent("交番")}/@35.681236,139.767125,16z`,
    );
    expect(directionsUrl(35.681236, 139.767125)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=35.681236,139.767125",
    );
  });
});

describe("見た印", () => {
  it("7日たった印は捨てる", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(pruneSeen({ "1": NOW - day, "2": NOW - 8 * day }, NOW)).toEqual({ "1": NOW - day });
  });
});

describe("サーバー: 選んだ足あとでカードを作る", () => {
  const src = readFileSync(path.join(__dirname, "../server/routers/ogp.ts"), "utf8");
  it("locationId を受け取り、本人の足あとが無ければ NOT_FOUND（最新の場所に落とさない）", () => {
    expect(src).toContain("locationId: z.number().int().positive().optional()");
    expect(src).toMatch(/getOwnLocationForShare\(db, ctx\.user\.id, options\.locationId\)/);
    expect(src).toMatch(/if \(!fp\) throw new TRPCError\(\{ code: "NOT_FOUND"/);
  });
  it("足あとの取得は本人・未削除に限る", () => {
    const q = readFileSync(path.join(__dirname, "../modules/encounter/db/queries.ts"), "utf8");
    const body = q.slice(q.indexOf("export async function getOwnLocationForShare"), q.indexOf("export async function softDeleteLocation"));
    expect(body).toContain("eq(locations.userId, userId)");
    expect(body).toContain("isNull(locations.deletedAt)");
  });
});
