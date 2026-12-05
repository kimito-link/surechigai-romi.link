/**
 * 地図の河川カメラ（国交省「川の防災情報」）の部品のテスト。
 * - 国／自治体の判定（国だけが画像を出してよい）
 * - 近い順の取り出し
 * - 公式ページ URL・画像 URL・出典
 * - 同梱データ（river-cameras-data.ts）が読めて、判定と食い違っていないこと
 * - CSP と外部リンクの許可リストに river.go.jp が入っていること
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isNationalOwner,
  nearestRiverCameras,
  buildRiverSourcePage,
  riverCameraImageUrl,
  riverImageAttribution,
  roundForRiverCameras,
  decodeRiverCameras,
  encodeRiverCameraRow,
  formatDistance,
  riverCameraChipLabel,
  nearestOf,
  withDistanceFrom,
  boxOverlapsRect,
  type RiverCamera,
} from "@/lib/live-camera/river-camera";
import { RIVER_CAMERAS_COMPACT } from "@/lib/live-camera/river-cameras-data";

// external-links.ts は react-native を読むので最小スタブを置く（live-camera-links.test.ts と同じ）
vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  Linking: { canOpenURL: vi.fn(), openURL: vi.fn() },
}));

describe("isNationalOwner", () => {
  it.each([
    "千曲川河川事務所",
    "札幌開発建設部",
    "青森河川国道事務所",
    "鳴瀬川総合開発工事事務所",
    "蓮ダム管理所",
    "小里川ダム管理支所",
    "利根川ダム統合管理事務所",
    "松本砂防事務所",
    "多治見砂防国道事務所",
  ])("国: %s", (owner) => {
    expect(isNationalOwner(owner)).toBe(true);
  });

  it.each([
    "長野県建設部河川課",
    "加東土木事務所",
    "宇都宮市",
    "北海道",
    "東京都",
    "富山土木センター",
    "北九州県土整備事務所",
    "相模川水系広域ダム管理事務所",
    "水資源機構　高山ダム管理所",
    "奈良県　天理ダム管理所",
    "",
  ])("国ではない: %s", (owner) => {
    expect(isNationalOwner(owner)).toBe(false);
  });

  it("空・null は国ではない（画像を出さない側に倒す）", () => {
    expect(isNationalOwner(null)).toBe(false);
    expect(isNationalOwner(undefined)).toBe(false);
  });
});

const cam = (id: string, lat: number, lng: number, over: Partial<RiverCamera> = {}): RiverCamera => ({
  id,
  name: `cam${id}`,
  lat,
  lng,
  kind: "cctv",
  national: true,
  river: "千曲川",
  municipality: "長野市",
  prefecture: "長野県",
  ownCd: "1",
  sysCamId: "2",
  ...over,
});

describe("nearestRiverCameras", () => {
  const list = [cam("a", 36.0, 138.0), cam("b", 36.1, 138.0), cam("c", 36.01, 138.0), cam("d", 35.0, 138.0)];

  it("近い順に limit 件、距離（m）つきで返す", () => {
    const got = nearestRiverCameras(list, 36.0, 138.0, 3);
    expect(got.map((c) => c.id)).toEqual(["a", "c", "b"]);
    expect(got[0].distanceM).toBe(0);
    // 緯度0.01度 ≒ 1.11km
    expect(got[1].distanceM).toBeGreaterThan(1100);
    expect(got[1].distanceM).toBeLessThan(1120);
  });

  it("既定は40件まで", () => {
    const many = Array.from({ length: 50 }, (_, i) => cam(String(i), 36 + i * 0.001, 138));
    expect(nearestRiverCameras(many, 36, 138)).toHaveLength(40);
  });

  it("元の配列を書き換えない", () => {
    const before = list.map((c) => c.id);
    nearestRiverCameras(list, 35, 138);
    expect(list.map((c) => c.id)).toEqual(before);
  });

  it("画面では地図の本当の中心から測り直して並べ直す（丸めた地点の距離を出さない）", () => {
    const fromRounded = nearestRiverCameras(list, 36.0, 138.0);
    const got = withDistanceFrom(fromRounded, { lat: 36.1, lng: 138.0 });
    expect(got[0].id).toBe("b");
    expect(got[0].distanceM).toBe(0);
  });

  it("座標は約1kmに丸める", () => {
    expect(roundForRiverCameras(36.123456)).toBe(36.12);
    expect(roundForRiverCameras(138.987)).toBe(138.99);
  });
});

describe("地図の札", () => {
  const near = [
    { id: "b", distanceM: 1234 },
    { id: "a", distanceM: 356 },
    { id: "c", distanceM: 356 },
  ];

  it("画面内にピンが無ければ最寄りの距離を出す（「40台」だけ出てピンが見えない、を作らない）", () => {
    expect(riverCameraChipLabel(near, 0)).toBe("最寄りのライブカメラ 356m");
    expect(riverCameraChipLabel([{ distanceM: 1234 }], 0)).toBe("最寄りのライブカメラ 1.2km");
  });

  it("画面内にピンがあれば見えている台数を出す", () => {
    expect(riverCameraChipLabel(near, 2)).toBe("ライブカメラ 2台");
  });

  it("カメラが無ければ出さない", () => {
    expect(riverCameraChipLabel([], 0)).toBeNull();
    expect(nearestOf([])).toBeNull();
  });

  it("押して開くのはいちばん近いカメラ（同じ距離は id 順）", () => {
    expect(nearestOf(near)?.id).toBe("a");
  });

  it("札は押せる（pointerEvents none に戻さない）", () => {
    const src = readFileSync(resolve(__dirname, "../components/map/river-camera-pins.tsx"), "utf8");
    const chip = src.slice(src.indexOf("export function RiverCameraCountChip"));
    expect(chip).toContain("<Pressable");
    expect(chip).toContain("onPress(nearest)");
    expect(chip).not.toContain('pointerEvents="none"');
  });
});

describe("「最新の足あと」の札と重なるピン", () => {
  const panel = { x: 12, y: 500, width: 351, height: 70 };
  it("札にかかるピンだけ前に出す対象になる", () => {
    expect(boxOverlapsRect({ x: 100, y: 530 }, 24, panel)).toBe(true);
    expect(boxOverlapsRect({ x: 100, y: 480 }, 24, panel)).toBe(true); // 押せる余白が札にかかる
    expect(boxOverlapsRect({ x: 100, y: 300 }, 24, panel)).toBe(false);
    expect(boxOverlapsRect({ x: 100, y: 476 }, 24, panel)).toBe(false); // 辺が接するだけ
    expect(boxOverlapsRect({ x: 100, y: 530 }, 24, null)).toBe(false);
  });
  it("前に出すのは札にかかるピンだけ（足あとのピンを覆わない）", () => {
    const src = readFileSync(resolve(__dirname, "../components/map/river-camera-pins.tsx"), "utf8");
    expect(src).toMatch(/pinOverlapsRect\(pixel, raiseOver\) && styles\.pinRaised/);
    expect(src).not.toMatch(/pin: \{[^}]*zIndex/);
    const map = readFileSync(resolve(__dirname, "../components/organisms/precision-tile-map.tsx"), "utf8");
    expect(map).toMatch(/raiseOver=\{showInfoPanel && latest \? infoPanelRect : null\}/);
  });
});

describe("URL と出典", () => {
  it("公式ページ: CCTV は itmkndCd=100、簡易型は 200", () => {
    expect(buildRiverSourcePage({ id: "207171001", kind: "cctv", ownCd: "7171", sysCamId: "7171001" })).toBe(
      "https://www.river.go.jp/kawabou/pc/tm?zm=15&itmkndCd=100&scamId=207171001&ownCd=7171&sysCamId=7171001",
    );
    expect(buildRiverSourcePage({ id: "9", kind: "simple", ownCd: "3", sysCamId: "4" })).toContain("itmkndCd=200");
  });

  it("画像 URL は5分ごとに変わり、5分の間は同じ", () => {
    const t0 = Date.UTC(2026, 11, 2, 14, 35, 0);
    const a = riverCameraImageUrl("207171001", t0);
    expect(a.startsWith("https://cam.river.go.jp/cam/now/207171001.jpg?t=")).toBe(true);
    expect(riverCameraImageUrl("207171001", t0 + 4 * 60 * 1000)).toBe(a);
    expect(riverCameraImageUrl("207171001", t0 + 5 * 60 * 1000)).not.toBe(a);
  });

  it("出典に該当ページの URL が入る", () => {
    const c = cam("207171001", 0, 0, { ownCd: "7171", sysCamId: "7171001" });
    expect(riverImageAttribution(c)).toBe(`出典：国土交通省 川の防災情報ホームページ（${buildRiverSourcePage(c)}）`);
  });

  it("距離の表示", () => {
    expect(formatDistance(850)).toBe("850m");
    expect(formatDistance(1234)).toBe("1.2km");
    expect(formatDistance(23_456)).toBe("23km");
  });
});

describe("軽量データ", () => {
  it("書いて読むと元に戻る（タブ・改行は空白にする）", () => {
    const c = cam("1", 36.5, 138.25, { name: "a\tb", river: null, national: false, kind: "simple" });
    const [back] = decodeRiverCameras(encodeRiverCameraRow(c));
    expect(back).toEqual({ ...c, name: "a b" });
  });

  it("同梱データが読めて、件数と既知のカメラが合う", () => {
    const all = decodeRiverCameras(RIVER_CAMERAS_COMPACT);
    expect(all.length).toBe(11302);
    // 加古川西脇: 加東土木事務所（兵庫県）＝自治体
    const nishiwaki = all.find((c) => c.id === "207171001");
    expect(nishiwaki).toMatchObject({ name: "加古川西脇", national: false, ownCd: "7171", sysCamId: "7171001" });
    // 国のカメラが約半分ある（判定が全部 false / 全部 true に壊れていない）
    const national = all.filter((c) => c.national).length;
    expect(national).toBeGreaterThan(5000);
    expect(national).toBeLessThan(8000);
    expect(all.every((c) => c.ownCd && c.sysCamId)).toBe(true);
  });

  it("画面側の部品は同梱データ（約1.3MB）を import しない", () => {
    for (const f of [
      "lib/live-camera/river-camera.ts",
      "hooks/use-river-cameras.ts",
      "components/map/river-camera-pins.tsx",
      "components/map/river-camera-sheet.tsx",
      "components/organisms/precision-tile-map.tsx",
      "components/organisms/web-trail-map.tsx",
    ]) {
      expect(readFileSync(resolve(__dirname, "..", f), "utf8"), f).not.toMatch(/from\s+["'][^"']*river-cameras-data/);
    }
  });
});

describe("CSP と外部リンク", () => {
  it("img-src に cam.river.go.jp がある", () => {
    const vercel = readFileSync(resolve(__dirname, "../vercel.json"), "utf8");
    const imgSrc = /img-src[^;]*/.exec(vercel)?.[0] ?? "";
    expect(imgSrc).toContain("https://cam.river.go.jp");
  });

  it("river.go.jp の公式ページを開ける", async () => {
    const { getAllowedDomains } = await import("@/lib/navigation/external-links");
    expect(getAllowedDomains()).toContain("river.go.jp");
    const host = new URL(
      buildRiverSourcePage({ id: "207171001", kind: "cctv", ownCd: "7171", sysCamId: "7171001" }),
    ).hostname;
    expect(getAllowedDomains().some((d) => host === d || host.endsWith(`.${d}`))).toBe(true);
  });
});
