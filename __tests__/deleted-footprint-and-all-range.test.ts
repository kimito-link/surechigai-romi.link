/**
 * 2026-12-29 moto g64y（1.0.6）で見つけた小さな2件の再発防止。
 * 1. 軌跡タブで足あとを消しても、現在地タブの「足あとを残しました」とマイページのシェア前プレビューが
 *    消した場所のまま残った
 * 2. みんなの居場所で「ぜんぶ」を押すと、広がらずに拡大された
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  View: "View", Text: "Text", Image: "Image", Pressable: "Pressable", Platform: { OS: "android", select: (o: Record<string, unknown>) => o.android ?? o.default },
  StyleSheet: { create: (s: unknown) => s },
}));
vi.mock("react-native-svg", () => ({ default: "Svg", Circle: "Circle" }));
vi.mock("@/lib/icons/material-icons", () => ({ default: "Icon" }));
vi.mock("@/components/molecules/map-tile", () => ({ MapTile: "MapTile" }));
vi.mock("@/components/organisms/precision-tile-map", () => ({
  getVisibleTiles: vi.fn(), metersPerPixelAtLat: vi.fn(), projectPoint: vi.fn(),
}));

import { watchCheckinInTrail } from "@/lib/checkin-deleted-guard";
import { allRangeMaxZoom } from "@/components/nearby/nearby-presence-map";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("完了画面の足あとが消されたか", () => {
  it("記録した直後で一覧にまだ無いときは、消されたとみなさない", () => {
    expect(watchCheckinInTrail(10, [9, 8], false)).toEqual({ seen: false, deleted: false });
  });

  it("一度一覧に出た足あとが一覧から消えたら、消されたとみなす", () => {
    const first = watchCheckinInTrail(10, [10, 9], false);
    expect(first).toEqual({ seen: true, deleted: false });
    expect(watchCheckinInTrail(10, [9, 8], first.seen)).toEqual({ seen: true, deleted: true });
  });

  it("一覧が読めていない・足あとの id が無いときは何もしない", () => {
    expect(watchCheckinInTrail(10, undefined, true).deleted).toBe(false);
    expect(watchCheckinInTrail(null, [1], true).deleted).toBe(false);
  });

  it("現在地タブはこの見分けで完了画面を閉じ、マイページは新しい足あとが変わるとカードを作り直す", () => {
    const checkin = read("components/checkin/checkin-authenticated-screen.tsx");
    expect(checkin).toContain("watchCheckinInTrail(");
    expect(checkin).toMatch(/if \(!watch\.deleted\) return;\s*setState\("idle"\)/);
    const mypage = read("components/mypage/mypage-authenticated-screen.tsx");
    expect(mypage).toContain("usePrefetchedShareCard(\n    latestTrailQuery.isFetched,\n    latestTrailId,");
    expect(read("hooks/use-prefetched-share-card.ts")).toContain("}, [enabled, sourceKey, start]);");
  });
});

describe("みんなの居場所の「ぜんぶ」", () => {
  it("いちばん広い距離（5km）の円が収まるズームより寄せない", () => {
    // 東京・地図の短辺 390px: 5km が短辺の 38% に収まるのは 13 前後。最大の 18 まで寄らない
    const z = allRangeMaxZoom(35.68, 390);
    expect(z).toBeLessThanOrEqual(13);
    expect(z).toBeGreaterThanOrEqual(10);
  });

  it("地図は「ぜんぶ」のとき、このズームを上限にする", () => {
    const src = read("components/nearby/nearby-presence-map.tsx");
    expect(src).toContain("if (origin) zoom = Math.min(zoom, allRangeMaxZoom(origin.lat, minSide));");
  });
});
