/**
 * 通りの名前の選び方（modules/encounter/core/street-name.ts）。
 * 実データは 2026-12-29 に Nominatim（zoom=17&layer=address&format=jsonv2）で取ったもの。
 * ★名前を作らない: 道路ではない・番号だけ・設備名・GPS が粗いときは null。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanStreetName, pickStreetName } from "../modules/encounter/core/street-name";

vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn() }));
vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  Share: { share: vi.fn() },
  Linking: { openURL: vi.fn(), canOpenURL: vi.fn() },
}));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));

const { buildMyLocationShareText } = await import("@/lib/share");

const ueno = { lat: 35.71, lng: 139.7768, accuracyM: 5 };
const showaDori = {
  category: "highway",
  type: "trunk",
  name: "昭和通り",
  boundingbox: ["35.7050", "35.7150", "139.7760", "139.7775"],
};

describe("pickStreetName", () => {
  it("道路そのものの名前を返す（東上野二丁目 → 昭和通り）", () => {
    expect(pickStreetName(showaDori, ueno)).toBe("昭和通り");
  });

  it("format=json の class でも読める", () => {
    const { category: _c, ...rest } = showaDori;
    expect(pickStreetName({ ...rest, class: "highway" }, ueno)).toBe("昭和通り");
  });

  it("地下街の通路「B1F」は出さない（渋谷駅前で実際に返った値）", () => {
    expect(pickStreetName({ ...showaDori, type: "pedestrian", name: "B1F" }, ueno)).toBeNull();
  });

  it("駅の歩道「JR東京駅;9番線」は出さない", () => {
    expect(pickStreetName({ ...showaDori, type: "footway", name: "JR東京駅;9番線" }, ueno)).toBeNull();
  });

  it("名前の無い道は null（作らない）", () => {
    expect(pickStreetName({ ...showaDori, name: "" }, ueno)).toBeNull();
    expect(pickStreetName({ ...showaDori, name: undefined }, ueno)).toBeNull();
  });

  it("道路でない物（建物・設備）は null", () => {
    expect(pickStreetName({ ...showaDori, category: "amenity", type: "parking" }, ueno)).toBeNull();
  });

  it("GPS の誤差が 50m を超えると出さない（隣の通りを出さないため）", () => {
    expect(pickStreetName(showaDori, { ...ueno, accuracyM: 80 })).toBeNull();
    expect(pickStreetName(showaDori, { ...ueno, accuracyM: 50 })).toBe("昭和通り");
  });

  it("精度が分からない記録は出してよい", () => {
    expect(pickStreetName(showaDori, { ...ueno, accuracyM: null })).toBe("昭和通り");
  });

  it("返ってきた道路の範囲から離れていたら別の道とみなす", () => {
    expect(pickStreetName(showaDori, { ...ueno, lng: 139.79 })).toBeNull();
  });

  it("結果が無いときは null", () => {
    expect(pickStreetName(null, ueno)).toBeNull();
  });
});

describe("cleanStreetName", () => {
  it.each([["押小路通"], ["渋谷センター街"], ["国道246号"], ["入谷口通り"]])("%s は通す", (n) => {
    expect(cleanStreetName(n)).toBe(n);
  });
  it.each([["164"], ["B1F"], ["２F"], ["エレベーター;2階"], ["Main Street"], ["駅前駐車場"], ["x"]])(
    "%s は落とす",
    (n) => {
      expect(cleanStreetName(n)).toBeNull();
    },
  );
});

describe("buildMyLocationShareText（通り名つき）", () => {
  it("通り名があれば「昭和通り（台東区）にいるよ。」", () => {
    expect(buildMyLocationShareText("台東区", "昭和通り").text).toBe(
      "昭和通り（台東区）にいるよ。キミの現在地を刻む。",
    );
  });
  it("通り名が無ければ今までどおり", () => {
    expect(buildMyLocationShareText("台東区", null).text).toBe("台東区にいるよ。キミの現在地を刻む。");
    expect(buildMyLocationShareText("台東区").text).toBe("台東区にいるよ。キミの現在地を刻む。");
  });
  it("地名が無ければ通り名だけ", () => {
    expect(buildMyLocationShareText(undefined, "昭和通り").text).toBe("昭和通りにいるよ。キミの現在地を刻む。");
  });
});

describe("reverseGeocodeStreetName", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("zoom=17&layer=address で1回だけ聞き、同じ地点はキャッシュする", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => showaDori }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const { reverseGeocodeStreetName } = await import("../modules/encounter/core/geocoding.js");
    expect(await reverseGeocodeStreetName(ueno.lat, ueno.lng, 5)).toBe("昭和通り");
    expect(await reverseGeocodeStreetName(ueno.lat, ueno.lng, 5)).toBe("昭和通り");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("zoom=17");
    expect(url).toContain("layer=address");
  });

  it("GPS が粗いときは問い合わせもしない", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { reverseGeocodeStreetName } = await import("../modules/encounter/core/geocoding.js");
    expect(await reverseGeocodeStreetName(ueno.lat, ueno.lng, 500)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("失敗しても null（チェックインを止めない）", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as Response));
    const { reverseGeocodeStreetName } = await import("../modules/encounter/core/geocoding.js");
    expect(await reverseGeocodeStreetName(ueno.lat, ueno.lng, 5)).toBeNull();
  });
});

describe("throttle（同時の呼び出しを1本ずつ通す）", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("同時に来た3件は 1.1 秒ずつあけて出る（前の作りは2件目と3件目が一緒に出ていた）", async () => {
    vi.useFakeTimers();
    const times: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        times.push(Date.now());
        return { ok: true, status: 200, json: async () => showaDori } as Response;
      }),
    );
    const { reverseGeocodeStreetName } = await import("../modules/encounter/core/geocoding.js");
    const a = reverseGeocodeStreetName(35.71, 139.7768, 5);
    const b = reverseGeocodeStreetName(35.7101, 139.7768, 5);
    const c = reverseGeocodeStreetName(35.7102, 139.7768, 5);
    await vi.advanceTimersByTimeAsync(5_000);
    await Promise.all([a, b, c]);
    expect(times).toHaveLength(3);
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(1_100);
    expect(times[2]! - times[1]!).toBeGreaterThanOrEqual(1_100);
  });
});
