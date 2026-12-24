/**
 * /u/<slug> の OGP は、その人が本当に記録した足あとだけを描く。2026-12-23。
 * URL の area・lat・lng を書き換えて、他人のページに「x にいるよ」のカードを作れた件の回帰テスト。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SharedFootprintLookup } from "../modules/encounter/db/queries";
import {
  IMAGE_FOOTPRINT_TOLERANCE_DEG,
  PAGE_FOOTPRINT_TOLERANCE_DEG,
  isVerifiedFrozenOgQuery,
  resolveVerifiedShareLocation,
  type FootprintLookups,
} from "../lib/ogp/verify-share-location";
import {
  buildOgRedirectImageTarget,
  featureShareLocationFirst,
  parseShareLocationFromQuery,
  type ShareLocationInfo,
} from "../lib/ogp/share-meta";

const latest: ShareLocationInfo = {
  area: "諏訪市",
  prefecture: "長野県",
  address: "諏訪市 長野県",
  lat: 36.001053,
  lng: 138.11652,
  hasLocation: true,
  zoom: 14,
  recordedAt: new Date("2026-12-20T00:00:00Z"),
};

const chinoRow = {
  status: "found" as const,
  area: "茅野市",
  prefecture: "長野県",
  address: "茅野駅, 茅野市, 長野県, 日本",
  lat: 35.99788,
  lng: 138.14705,
  recordedAt: new Date("2026-08-23T03:00:00Z"),
};

const missing: SharedFootprintLookup = { status: "missing" };

function lookups(over: Partial<FootprintLookups> = {}): FootprintLookups {
  return {
    at: vi.fn(async () => missing),
    near: vi.fn(async () => missing),
    ...over,
  };
}

describe("resolveVerifiedShareLocation（HTML に出す場所）", () => {
  it("足あとの無い時刻＋書き換えた地名・座標では、URL の値を使わず最新の公開地点を出す", async () => {
    const queryHint = parseShareLocationFromQuery({
      v: "1700000000000",
      area: "x",
      lat: "35",
      lng: "138",
    });
    const l = lookups();
    const got = await resolveVerifiedShareLocation({ info: latest, queryHint, lookups: l });
    expect(got).toEqual(latest);
    expect(got?.area).not.toBe("x");
    expect(l.near).toHaveBeenCalledWith(35, 138, PAGE_FOOTPRINT_TOLERANCE_DEG);
  });

  it("v が足あとと一致すれば、その時の場所を DB の値で出す（URL の地名は使わない）", async () => {
    const queryHint = parseShareLocationFromQuery({
      v: String(chinoRow.recordedAt.getTime()),
      area: "x",
      lat: "35",
      lng: "138",
      zoom: "14",
    });
    const got = await resolveVerifiedShareLocation({
      info: latest,
      queryHint,
      lookups: lookups({ at: async () => chinoRow }),
    });
    expect(got).toMatchObject({
      area: "茅野市",
      lat: 35.99788,
      lng: 138.14705,
      address: chinoRow.address,
      recordedAt: chinoRow.recordedAt,
    });
  });

  it("v で見つからなくても、座標がその人の本物の足あとに重なれば、その足あとを出す（古いポストを壊さない）", async () => {
    const queryHint = parseShareLocationFromQuery({
      v: "1",
      area: "茅野市",
      pref: "長野県",
      lat: "35.9979",
      lng: "138.1471",
    });
    const got = await resolveVerifiedShareLocation({
      info: latest,
      queryHint,
      lookups: lookups({ near: async () => chinoRow }),
    });
    expect(got?.area).toBe("茅野市");
    expect(got?.lat).toBe(35.99788);
  });

  it("本人が消した・非公開にした足あとは出さず、最新の公開地点にする", async () => {
    const queryHint = parseShareLocationFromQuery({
      v: String(chinoRow.recordedAt.getTime()),
      area: "茅野市",
      lat: "35.99788",
      lng: "138.14705",
    });
    const l = lookups({ at: async () => ({ status: "hidden" }) });
    const got = await resolveVerifiedShareLocation({ info: latest, queryHint, lookups: l });
    expect(got).toEqual(latest);
    expect(l.near).not.toHaveBeenCalled();
  });

  it("クエリが無ければ最新の公開地点", async () => {
    const got = await resolveVerifiedShareLocation({
      info: latest,
      queryHint: null,
      lookups: lookups(),
    });
    expect(got).toEqual(latest);
  });

  it("地名だけのクエリ（座標なし）も URL の地名は使わない", async () => {
    const queryHint = parseShareLocationFromQuery({ area: "x" });
    const got = await resolveVerifiedShareLocation({ info: null, queryHint, lookups: lookups() });
    expect(got).toBeNull();
  });
});

describe("isVerifiedFrozenOgQuery（og:image の凍結入口）", () => {
  const near = async (lat: number, lng: number) =>
    Math.abs(lat - chinoRow.lat) < 1e-4 && Math.abs(lng - chinoRow.lng) < 1e-4 ? chinoRow : missing;

  it("HTML が出す地図 URL（本物の足あと）は通す", async () => {
    const ogUrl = buildOgRedirectImageTarget({
      location: { ...chinoRow, hasLocation: true, zoom: 14 },
      username: null,
      version: chinoRow.recordedAt.getTime(),
    });
    await expect(isVerifiedFrozenOgQuery(ogUrl, near)).resolves.toBe(true);
  });

  it("地名を書き換えたものは通さない", async () => {
    const ogUrl = buildOgRedirectImageTarget({
      location: { ...chinoRow, area: "x", hasLocation: true, zoom: 14 },
      username: null,
      version: 1,
    });
    await expect(isVerifiedFrozenOgQuery(ogUrl, near)).resolves.toBe(false);
  });

  it("行っていない座標は通さない", async () => {
    const ogUrl = buildOgRedirectImageTarget({
      location: { ...chinoRow, lat: 35, lng: 138, hasLocation: true, zoom: 14 },
      username: null,
      version: 1,
    });
    await expect(isVerifiedFrozenOgQuery(ogUrl, near)).resolves.toBe(false);
  });

  it("名前・アイコンなど HTML が出さないキーが付いたものは通さない", async () => {
    const base = buildOgRedirectImageTarget({
      location: { ...chinoRow, hasLocation: true, zoom: 14 },
      username: null,
      version: 1,
    });
    await expect(isVerifiedFrozenOgQuery(`${base}&name=someone`, near)).resolves.toBe(false);
    await expect(
      isVerifiedFrozenOgQuery(`${base}&avatar=https://example.com/a.png`, near),
    ).resolves.toBe(false);
    await expect(isVerifiedFrozenOgQuery(`${base}&area=x`, near)).resolves.toBe(false);
  });

  it("照合は狭い許容差（単精度の誤差ぶん）で行う", async () => {
    const spy = vi.fn(async () => chinoRow);
    const ogUrl = buildOgRedirectImageTarget({
      location: { ...chinoRow, hasLocation: true, zoom: 14 },
      username: null,
      version: 1,
    });
    await isVerifiedFrozenOgQuery(ogUrl, spy);
    expect(spy).toHaveBeenCalledWith(chinoRow.lat, chinoRow.lng, IMAGE_FOOTPRINT_TOLERANCE_DEG);
    expect(IMAGE_FOOTPRINT_TOLERANCE_DEG).toBeLessThan(0.0001);
  });
});

describe("/u/<slug> の画面（人が開く地図）", () => {
  it("URL の地点が一覧に無ければ、行っていない場所を補わない", () => {
    const rows = [
      {
        id: 1,
        h3R8: "a",
        latGrid: 36,
        lngGrid: 138.1,
        lat: 36.001053,
        lng: 138.11652,
        accuracyM: 10,
        municipality: "諏訪市",
        prefecture: "長野県",
        address: null,
        recordedAt: new Date(),
        visibility: "public",
      },
    ];
    const fake = parseShareLocationFromQuery({ area: "x", lat: "35", lng: "138", v: "1" });
    expect(featureShareLocationFirst(rows, fake, { insertIfMissing: false })).toEqual(rows);
  });
});

describe("返した後の先回り凍結が走りきる（Issue #210）", () => {
  const src = readFileSync("api/u/[slug].ts", "utf8");
  it("waitUntil を使い、send の後の素の await に戻さない", () => {
    expect(src).toContain('from "@vercel/functions"');
    expect(src).toMatch(/runAfterResponse\(warmFrozenMapCard\(/);
    expect(src).toMatch(/runAfterResponse\(writeFrozenOgCard\(/);
    expect(src).not.toMatch(/await warmFrozenMapCard\(/);
  });
});

describe("足あとの照合は、軌跡ページと同じく非公開の人・自宅マスクを出さない（別 AI レビューの指摘 2026-12-23）", () => {
  const src = readFileSync("modules/encounter/db/queries.ts", "utf8");
  const body = (name: string) => {
    const start = src.indexOf(`export async function ${name}(`);
    expect(start).toBeGreaterThan(-1);
    const next = src.indexOf("\nexport ", start + 1);
    return src.slice(start, next === -1 ? undefined : next);
  };
  for (const name of ["getSharedFootprintAt", "findSharedFootprintNear"]) {
    it(`${name} は trailVisibility を canViewerAccessOwnerTrail で見て、homeMaskCell のセルを外す`, () => {
      const fn = body(name);
      expect(fn).toMatch(/canViewerAccessOwnerTrail\(db, u\.id, null, settings\?\.trailVisibility\)/);
      expect(fn).toContain('if (!allowed) return { status: "hidden" }');
      expect(fn).toMatch(/shouldMaskHomeCellFromShare\(homeMaskCell, null, u\.id\)/);
      expect(fn).toMatch(/maskHome && row\.h3R8 === homeMaskCell/);
    });
  }
});

describe("1回目の HTML を短くする（2026-12-24、X の下書きで画像を取りに来なかった件）", () => {
  it("最新の公開地点と足あとの照合を同時に引く（直列に戻さない）", () => {
    const src = readFileSync("api/u/[slug].ts", "utf8");
    expect(src).toMatch(/Promise\.all\(\[\s*getShareInfoBySlug\(/);
  });
  it("getShareInfoBySlug は @ID の解決と設定の読み込みを同時に走らせる", () => {
    const src = readFileSync("modules/encounter/db/queries.ts", "utf8");
    const fn = src.slice(src.indexOf("export async function getShareInfoBySlug("));
    expect(fn.slice(0, 4000)).toMatch(/Promise\.all\(\[\s*resolveProfile\(\),/);
  });
});
