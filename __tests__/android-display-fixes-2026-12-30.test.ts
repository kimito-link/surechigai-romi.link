/**
 * 1.0.7 の Android 表示で見つかった食い違い・切れを、同じ作りに戻したら落とす。
 * 画面の描画基盤は無いので、判断の関数と、画面が読む元だけを見る。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("今日の足あと（JST）", () => {
  it("mySignal の今日は JST の日付で決める", () => {
    const src = read("modules/encounter/db/dashboard-queries.ts");
    expect(src).toMatch(/isRecordedOnJstToday\(latestRecordedAt/);
    expect(src).not.toMatch(/dayStart\.setHours\(0,\s*0,\s*0,\s*0\)/);
  });

  it("ポスト下部の記録済み表示は、上部とマイページと同じ checkedInToday を使う", () => {
    const src = read("components/post/post-authenticated-screen.tsx");
    expect(src).toMatch(/mySignal\?\.checkedInToday === true/);
    expect(src).toMatch(/isAuthenticated && mySignal && !showFirstCheckinShare/);
    expect(src).not.toMatch(/24 \* 60 \* 60 \* 1000/);
    expect(read("components/post/home-status-line.tsx")).toContain("今日はまだ足あとがありません");
    expect(read("hooks/use-screen-context-bar.tsx")).toContain("今日まだチェックインしていません");
  });
});

describe("いまの様子のライブ配信", () => {
  it("市区町村があるときは県で引き直さない", () => {
    const src = read("api/live-stream.ts");
    expect(src).toMatch(/if \(!stream && !municipality && prefecture\)/);
    expect(src).not.toMatch(/if \(!stream && prefecture && prefecture !== municipality\)/);
  });

  it("場所が変わったら前の配信を残さず、返ってきた配信もその場所か確かめる", () => {
    const src = read("hooks/use-live-stream.ts");
    expect(src).toMatch(/setStream\(null\)/);
    expect(src).toMatch(/matchesPlace\(data\.stream, place, prefecture\)/);
    expect(src).toMatch(/cache\.delete\(key\)/);
  });
});

describe("画面に出す版", () => {
  it("マイページ設定の末尾もヘッダーも同じ版の元を使う", () => {
    expect(read("components/mypage/mypage-screen-view.tsx")).toMatch(/appMarketingVersion\(\)/);
    expect(read("components/mypage/mypage-screen-view.tsx")).not.toMatch(/v1\.0\.0/);
    expect(read("components/brand/brand-home-link.tsx")).toMatch(/appMarketingVersion\(\)/);
    expect(read("components/organisms/global-menu.tsx")).toMatch(/appMarketingVersion\(\)/);
    expect(read("lib/app-marketing-version.ts")).toMatch(/marketingVersion/);
  });
});

describe("切れと押しやすさ", () => {
  it("日本地図は枠に収める", () => {
    const src = read("components/organisms/japan-radar-map.tsx");
    expect(src).toMatch(/fitJapanRadarMapSize/);
    expect(src).not.toMatch(/minDim \* 2\.2/);
  });

  it("幅指定の無い地図は親の枠に合わせ、拡大の目安は縮めない", () => {
    const src = read("components/organisms/precision-tile-map.tsx");
    expect(src).toMatch(/measuredWidth/);
    expect(src).toMatch(/minWidth: 28/);
  });

  it("ライブカメラの閉じるは濃い文字で、下の安全領域と 44 の高さを取る", () => {
    for (const file of ["components/map/river-camera-sheet.tsx", "components/map/footprint-sheet.tsx"]) {
      const src = read(file);
      expect(src).toMatch(/useSafeAreaInsets/);
      expect(src).toMatch(/minHeight: touchTarget\.minSize/);
      expect(src).toMatch(/closeButtonText:[\s\S]*color: color\.textPrimary/);
    }
  });

  it("細いヘッダーの画面名は2行まで出す", () => {
    expect(read("components/brand/brand-home-link.tsx")).toMatch(/titleLines = shownTitle === PRODUCT_SUBTITLE \? 1 : 2/);
  });

  it("いまここにいるは縮めて折り返さない", () => {
    const src = read("components/events/events-screen.tsx");
    expect(src).toMatch(/joinText: \{[^}]*flexShrink: 0/);
    expect(src).toMatch(/当日ページ・共有/);
    expect(src).toMatch(/いまここにいる/);
  });
});
