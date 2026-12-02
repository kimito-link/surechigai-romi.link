import { describe, expect, it } from "vitest";
import { pickNearbyRide } from "@/lib/nearby-ride/types";

describe("pickNearbyRide", () => {
  const nearby = {
    spots: [
      { kind: "port", service: "docomo", name: "A", walkMin: 1, available: 0 },
      { kind: "port", service: "hello", name: "B", walkMin: 2, available: 3 },
      { kind: "port", service: "docomo", name: "C", walkMin: 3, available: null },
      { kind: "port", service: "docomo", name: "D", walkMin: 4, available: 1 },
      { kind: "area", service: "luup", name: "東京エリア" },
    ],
    labels: { docomo: "ドコモ・バイクシェア", hello: "HELLO CYCLING", luup: "LUUP" },
    credits: ["ドコモ（CC BY 4.0）"],
  };
  const toilets = {
    toilets: [
      { kind: "borrow", name: "", walkMin: 5 },
      { kind: "public", name: "駅前公衆トイレ", walkMin: 2 },
    ],
    credits: ["© OpenStreetMap contributors"],
  };

  it("空き0台は後ろに回し、近い順に3件まで", () => {
    const r = pickNearbyRide(nearby, toilets);
    expect(r.rides.map((x) => x.name)).toEqual(["B", "C", "D"]);
    expect(r.rides[0].sub).toBe("HELLO CYCLING");
  });

  it("エリアだけのサービスは名前だけ返す", () => {
    expect(pickNearbyRide(nearby, toilets).areas).toEqual(["LUUP"]);
  });

  it("トイレは近い順。名前が無ければ種類で呼ぶ", () => {
    const r = pickNearbyRide(nearby, toilets);
    expect(r.toilets.map((x) => x.name)).toEqual(["駅前公衆トイレ", "借りられるトイレ"]);
  });

  it("出したデータの出典だけを付ける", () => {
    expect(pickNearbyRide(nearby, null).credits).toEqual(["ドコモ（CC BY 4.0）"]);
    expect(pickNearbyRide(null, null)).toEqual({ rides: [], toilets: [], areas: [], credits: [] });
  });
});

import { roundForNearby, NEARBY_RIDE_OPEN_URL } from "@/lib/nearby-ride/types";

describe("roundForNearby / NEARBY_RIDE_OPEN_URL", () => {
  it("小数3桁に丸める（約100m）", () => {
    expect(roundForNearby(35.681236)).toBe("35.681");
    expect(roundForNearby(139.76712)).toBe("139.767");
  });
  it("地図で全部見るに流入元が付く", () => {
    expect(new URL(NEARBY_RIDE_OPEN_URL).searchParams.get("utm_source")).toBe("surechigai");
  });
});

describe("googleMapsNearbyUrl", () => {
  it("座標を丸めずに Google マップの検索 URL を作る", async () => {
    const { googleMapsNearbyUrl } = await import("@/lib/nearby-ride/types");
    const url = googleMapsNearbyUrl(36.238123, 137.972456);
    expect(url.startsWith("https://www.google.com/maps/search/")).toBe(true);
    expect(url).toContain("@36.238123,137.972456,17z");
  });
});

describe("googleMapsNearbyUrl（コンビニ）", () => {
  it("検索語を差し替えられる", async () => {
    const { googleMapsNearbyUrl } = await import("@/lib/nearby-ride/types");
    expect(googleMapsNearbyUrl(35.6, 139.7, "コンビニ")).toContain(encodeURIComponent("コンビニ"));
  });
});

describe("トイレ情報（X で教える・見る）", () => {
  it("下書き文に場所と3項目が入る", async () => {
    const { toiletReportText } = await import("@/lib/nearby-ride/types");
    const t = toiletReportText("港区赤坂");
    expect(t).toContain("港区赤坂");
    expect(t).toContain("借りられた");
    expect(t).toContain("ウォシュレット");
    expect(t).toContain("便座除菌");
  });
  it("X 検索 URL はハッシュタグと地名を含む", async () => {
    const { toiletSearchUrl, TOILET_HASHTAG } = await import("@/lib/nearby-ride/types");
    const q = new URL(toiletSearchUrl("港区")).searchParams.get("q");
    expect(q).toBe(`#${TOILET_HASHTAG} 港区`);
  });
  it("場所の URL は座標を丸めない", async () => {
    const { googleMapsPlaceUrl } = await import("@/lib/nearby-ride/types");
    expect(googleMapsPlaceUrl(35.672345, 139.736789)).toContain("35.672345,139.736789");
  });
});
