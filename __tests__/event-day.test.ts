import { describe, expect, it } from "vitest";
import {
  buildEventReportMailto,
  canJoinNow,
  isEventLiveAt,
  extractVenueCoordinates,
  formatEventWhenJst,
  mergeLiveAndUpcoming,
} from "../modules/event/core/event-day";
import { FUNNEL_ENTRIES, FUNNEL_STEPS, normalizeFunnelEvent } from "../modules/encounter/core/funnel";

describe("extractVenueCoordinates", () => {
  it("「座標:」の行から正確な座標を丸めずに取る", () => {
    expect(extractVenueCoordinates("コミックマーケット109\n座標: 35.6298, 139.7942")).toEqual({
      lat: 35.6298,
      lng: 139.7942,
    });
    expect(extractVenueCoordinates("会場の座標：35.629812,139.794211")).toEqual({ lat: 35.629812, lng: 139.794211 });
  });

  it("Google マップの URL から取る", () => {
    expect(
      extractVenueCoordinates("地図 https://www.google.com/maps/place/x/@35.6298,139.7942,17z"),
    ).toEqual({ lat: 35.6298, lng: 139.7942 });
  });

  it("本文の数字の組を座標と誤読しない・空は null", () => {
    expect(extractVenueCoordinates("東1, 2ホール 12, 3 番")).toBeNull();
    expect(extractVenueCoordinates(null)).toBeNull();
    expect(extractVenueCoordinates("座標: どこか")).toBeNull();
  });
});

describe("formatEventWhenJst", () => {
  it("複数日は日本時間の日付と曜日で出す", () => {
    expect(formatEventWhenJst("2026-12-29T01:00:00Z", "2026-12-31T07:00:00Z")).toBe(
      "12/29(火) 10:00〜12/31(木) 16:00",
    );
  });
  it("同日は終了時刻だけ・終了なしは〜で終える", () => {
    expect(formatEventWhenJst("2026-12-29T01:00:00Z", "2026-12-29T07:00:00Z")).toBe("12/29(火) 10:00〜16:00");
    expect(formatEventWhenJst("2026-12-29T01:00:00Z", null)).toBe("12/29(火) 10:00〜");
  });
});

describe("canJoinNow / mergeLiveAndUpcoming / 通報", () => {
  it("ライブ中だけ「いまここにいる」を押せる", () => {
    expect(canJoinNow({ status: "live" })).toBe(true);
    expect(canJoinNow({ status: "upcoming" })).toBe(false);
    expect(canJoinNow({ status: "ended" })).toBe(false);
  });
  it("ライブ中が先・重複は落とす", () => {
    expect(mergeLiveAndUpcoming([{ id: 2 }], [{ id: 1 }, { id: 2 }, { id: 3 }]).map((e) => e.id)).toEqual([2, 1, 3]);
  });
  it("通報は運営宛メールで、件名に集まりの id が入る", () => {
    const url = buildEventReportMailto("support@example.com", { id: 42, title: "C109" });
    expect(url.startsWith("mailto:support@example.com?subject=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("集まりの通報 #42");
  });
});

describe("funnel: 会場のいま", () => {
  it("events_view / event_join と入口が許可されている", () => {
    expect(FUNNEL_STEPS).toContain("events_view");
    expect(FUNNEL_STEPS).toContain("event_join");
    expect(normalizeFunnelEvent({ step: "events_view", entry: "event_menu" })).toEqual({
      step: "events_view",
      entry: "event_menu",
    });
    expect(normalizeFunnelEvent({ step: "events_view", entry: "event_banner" })?.entry).toBe("event_banner");
    expect(normalizeFunnelEvent({ step: "event_join" })).toEqual({ step: "event_join", entry: "none" });
    for (const v of [...FUNNEL_STEPS, ...FUNNEL_ENTRIES]) expect(v.length).toBeLessThanOrEqual(32);
  });
});

describe("isEventLiveAt（登録した開始・終了で自動的にライブ／終了）", () => {
  const c109 = { status: "upcoming", startAt: "2026-12-29T01:30:00Z", endAt: "2026-12-31T08:00:00Z" };
  it("開始前は予定のまま、開始時刻からライブ、終了時刻で自動的に終わる", () => {
    expect(isEventLiveAt(c109, new Date("2026-12-29T00:00:00Z"))).toBe(false);
    expect(isEventLiveAt(c109, new Date("2026-12-29T01:30:00Z"))).toBe(true);
    expect(isEventLiveAt(c109, new Date("2026-12-30T12:00:00Z"))).toBe(true);
    expect(isEventLiveAt(c109, new Date("2026-12-31T08:00:00Z"))).toBe(false);
  });
  it("手でライブにしたものは開始前でもライブ、ただし終了時刻を過ぎたら終わり", () => {
    expect(isEventLiveAt({ ...c109, status: "live" }, new Date("2026-12-28T12:00:00Z"))).toBe(true);
    expect(isEventLiveAt({ ...c109, status: "live" }, new Date("2026-12-31T09:00:00Z"))).toBe(false);
    // サーバーの listLivePublic は liveCheckinAt の無い live を出さないので、画面でもライブにしない
    expect(isEventLiveAt({ ...c109, status: "live", liveCheckinAt: null }, new Date("2026-12-30T00:00:00Z"))).toBe(false);
    expect(isEventLiveAt({ ...c109, status: "live", liveCheckinAt: "2026-12-29T00:00:00Z" }, new Date("2026-12-30T00:00:00Z"))).toBe(true);
  });
  it("中止・終了にしたものは時刻に関係なくライブにならない", () => {
    expect(isEventLiveAt({ ...c109, status: "canceled" }, new Date("2026-12-30T00:00:00Z"))).toBe(false);
    expect(isEventLiveAt({ ...c109, status: "ended" }, new Date("2026-12-30T00:00:00Z"))).toBe(false);
  });
  it("終了時刻が無い予定は自動でライブにしない（古い試験の集まりが永久に残らないように）", () => {
    expect(isEventLiveAt({ status: "upcoming", startAt: "2026-07-17T11:33:09Z", endAt: null }, new Date("2026-12-24T05:00:00Z"))).toBe(false);
    // 手でライブにしたものは終了時刻が無くてもライブ
    expect(isEventLiveAt({ status: "live", startAt: "2026-07-17T11:33:09Z", endAt: null }, new Date("2026-12-24T05:00:00Z"))).toBe(true);
  });
  it("「いまここにいる」は同じ判定で押せる", () => {
    expect(canJoinNow(c109, new Date("2026-12-30T00:00:00Z"))).toBe(true);
    expect(canJoinNow(c109, new Date("2026-12-28T00:00:00Z"))).toBe(false);
  });
});

describe("eventDescriptionForDisplay（当日ページに断り書きを出す）", () => {
  it("座標と地図URLの行を外し、非公式の断り書きは残す", async () => {
    const { eventDescriptionForDisplay } = await import("../modules/event/core/event-day");
    const out = eventDescriptionForDisplay(
      [
        "コミックマーケット109 の会場です。",
        "すれ違ひ通信が載せている非公式の案内です。コミックマーケット準備会とは関係ありません。",
        "座標: 35.630508, 139.792313",
        "https://www.google.com/maps/@35.63,139.79,17z",
      ].join("\n"),
    );
    expect(out).toContain("非公式の案内です");
    expect(out).not.toContain("35.630508");
    expect(out).not.toContain("google.com/maps");
  });

  it("空なら空文字", async () => {
    const { eventDescriptionForDisplay } = await import("../modules/event/core/event-day");
    expect(eventDescriptionForDisplay(null)).toBe("");
  });
});

describe("当日ページは「公式」を名乗らない", () => {
  it("画面とメタ HTML の表示文字列に「公式」が無い（コメントは除く）", async () => {
    const fs = await import("node:fs");
    for (const f of ["app/e/[id].tsx", "api/e/[id].ts"]) {
      const code = fs
        .readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(code.replace(/非公式/g, "")).not.toMatch(/公式/);
    }
  });
});

describe("当日ページの別 AI レビュー対応（2026-12-24）", () => {
  it("行の途中の Google マップ URL も説明から消える", async () => {
    const { eventDescriptionForDisplay } = await import("../modules/event/core/event-day");
    const out = eventDescriptionForDisplay("会場はここ https://www.google.com/maps/@35.63,139.79,17z です");
    expect(out).toBe("会場はここ です");
    expect(eventDescriptionForDisplay("https://maps.google.com/?q=35.6,139.7")).toBe("");
  });

  it("限定公開の集まりはカードにピンを描かない（visibility を見る）", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("components/events/events-screen.tsx", "utf8");
    expect(src).toMatch(/event\.visibility === "public" \? extractVenueCoordinates\(event\.description\) : null/);
  });

  it("当日ページはゲストのシェルで開き、ログイン後は当日ページへ戻る", async () => {
    const { shouldUseGuestWebShell } = await import("../lib/clerk-public-routes");
    expect(shouldUseGuestWebShell("/e/7")).toBe(true);
    const fs = await import("node:fs");
    expect(fs.readFileSync("app/e/[id].tsx", "utf8")).toMatch(/returnTo=\{`\/e\/\$\{event\.id\}`\}/);
    expect(fs.readFileSync("components/events/events-screen.tsx", "utf8")).not.toMatch(/returnTo: "\/events"/);
  });
});
