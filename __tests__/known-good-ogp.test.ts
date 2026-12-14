/**
 * X 共有カードの症状の計器(scripts/measure-ogp.mjs)と良い版の印(scripts/known-good.mjs)の判定。
 * 本番には行かない。判定の部分だけを固定する。
 */
import { describe, expect, it } from "vitest";
import { classifyPixels, medianOfRuns, judge, ogImageOf, renderUrl, httpWhy, WHY, timeSummary, timeChange } from "../scripts/measure-ogp.mjs";
import { knownGoodVerdict, knownGoodBody, versionName } from "../scripts/known-good.mjs";

const SHA = "917fe01288dfddeb05fa746e41b9a749ae5bef1c";
const measured = (wrong: number, none = 0, unopen = 0) => ({
  instrument: "measure-ogp",
  base: "https://surechigai.kimito.link",
  runs: 3,
  measuredAt: "2026-12-14T00:00:00.000Z",
  measuredSha: SHA,
  unmeasuredReason: null,
  summary: {
    wrongCards: { value: wrong, runs: [wrong, wrong, wrong] },
    noResult: { value: none, runs: [none, none, none] },
    unopenable: { value: unopen, runs: [unopen, unopen, unopen] },
  },
});

describe("画素の割合で地図カードか禁止の形かを決める（2026-12-14 本番の実測）", () => {
  it("地図カードは map", () => {
    expect(classifyPixels({ bright: 0.47, navy: 0.001, dark: 0.004 })).toBe("map");
  });
  it("紺の文字カード（/s/YgK3MvrGsXcz）は navy-text", () => {
    expect(classifyPixels({ bright: 0.043, navy: 0.915, dark: 0.909 })).toBe("navy-text");
  });
  it("夜景・og-default.png は night", () => {
    expect(classifyPixels({ bright: 0.079, navy: 0.001, dark: 0.879 })).toBe("night");
  });
});

describe("未測定を合格に見せない", () => {
  it("1回でも測れなかった回があれば中央値も null", () => {
    expect(medianOfRuns([0, null, 0])).toBeNull();
    expect(medianOfRuns([])).toBeNull();
    expect(medianOfRuns([0, 1, 0])).toBe(0);
  });
  it("null は na、1件でも症状があれば bad", () => {
    expect(judge("wrongCards", null)).toBe("na");
    expect(judge("wrongCards", 0)).toBe("good");
    expect(judge("wrongCards", 1)).toBe("bad");
  });
  it("結果のファイルが無い・未測定の理由がある・版が違う → 印を付けない（未測定）", () => {
    expect(knownGoodVerdict(null)).toMatchObject({ ok: false, unmeasured: true });
    expect(knownGoodVerdict({ ...measured(0), unmeasuredReason: "本番に届かない" }, SHA)).toMatchObject({ ok: false, unmeasured: true });
    expect(knownGoodVerdict(measured(0), "0000000aaaa")).toMatchObject({ ok: false, unmeasured: true });
    const partial = measured(0);
    partial.summary.noResult = { value: null as unknown as number, runs: [] };
    expect(knownGoodVerdict(partial, SHA)).toMatchObject({ ok: false, unmeasured: true });
  });
  it("症状が1件でもあれば印を付けない（条件を満たさない）", () => {
    expect(knownGoodVerdict(measured(1), SHA)).toMatchObject({ ok: false, unmeasured: false });
  });
  it("全部測れて 0 件なら良い版", () => {
    expect(knownGoodVerdict(measured(0), SHA)).toEqual({ ok: true, unmeasured: false, reasons: [] });
  });
});

describe("印と計測の補助", () => {
  it("版の名前は <アプリの版>-<コミット7桁>", () => {
    expect(versionName("1.0.2", SHA)).toBe("1.0.2-917fe01");
  });
  it("印の文に戻し方と数字が入る", () => {
    const body = knownGoodBody(measured(0), { version: "1.0.2-917fe01", sha: SHA });
    expect(body).toContain("node scripts/follow-target.mjs --pin known-good/1.0.2-917fe01");
    expect(body).toContain("| 正解と違うカード | 0件 | 0 / 0 / 0 |");
  });
  it("結果に書く理由は決まった文だけ（本番の応答をそのまま書かない）", () => {
    expect(httpWhy(503)).toBe(WHY.http5xx);
    expect(httpWhy(404)).toBe(WHY.http4xx);
    expect(httpWhy(302)).toBe(WHY.httpOther);
    expect(Object.values(WHY).every((w) => typeof w === "string" && !w.includes("${"))).toBe(true);
  });
  it("og:image を HTML から取り出す", () => {
    const html = '<meta property="og:image" content="https://surechigai.kimito.link/api/u/x?img=1&amp;og=a" />';
    expect(ogImageOf(html)).toBe("https://surechigai.kimito.link/api/u/x?img=1&og=a");
    expect(ogImageOf("<html></html>")).toBeNull();
  });
  it("描画の URL は回ごとに _m を変えて CDN の写しを避ける", () => {
    const u = new URL(renderUrl("https://e.x", { lat: 1, lng: 2, area: "諏訪市", pref: "長野県" }, "abc-1"));
    expect(u.pathname).toBe("/api/og");
    expect(u.searchParams.get("_m")).toBe("abc-1");
    expect(u.searchParams.get("area")).toBe("諏訪市");
  });
});

describe("時間は5回測って揺れ幅を出し、それより小さい差では原因を言わない（注意止まり）", () => {
  it("中央値と揺れ幅(最大−最小)。1回でも測れない回があれば未測定", () => {
    expect(timeSummary([1581, 1553, 1569, 1570, 1560])).toEqual({ value: 1569, spread: 28, runs: [1581, 1553, 1569, 1570, 1560] });
    expect(timeSummary([1500, null, 1600]).value).toBeNull();
    expect(timeSummary([]).value).toBeNull();
  });
  it("差が揺れ幅の内なら原因を言わない", () => {
    expect(timeChange({ value: 1562, spread: 98 }, { value: 1569, spread: 28 })).toBe("within-noise");
    expect(timeChange({ value: 1700, spread: 30 }, { value: 1569, spread: 28 })).toBe("slower");
    expect(timeChange({ value: 1400, spread: 30 }, { value: 1569, spread: 28 })).toBe("faster");
    expect(timeChange({ value: null, spread: null }, { value: 1569, spread: 28 })).toBe("unmeasured");
    expect(timeChange({ value: 1500, spread: 10 }, null)).toBe("unmeasured");
  });
});
