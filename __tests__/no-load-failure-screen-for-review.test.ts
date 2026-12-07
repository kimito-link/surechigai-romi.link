/**
 * 外部の読み込みが失敗しても「読み込めませんでした」「読み込み中…」のまま止まる画面を出さない。
 *
 * ★2026-12-07 に必要になった理由:
 * iOS 1.0.2(build 571) が Guideline 2.1(a)「Unable to load contents」で却下された
 * （iPad Air 11-inch (M3) / iPadOS 27.2.1・米国の審査）。
 * 1.0.2 で入れた川のライブカメラの画像は cam.river.go.jp から端末が直接読むが、
 * 日本の外からの取得は 403 で断られるため、海外の審査員には失敗画面に見えていた。
 *
 * 守ること:
 *   1. 川カメラの画像が読めないときは失敗の文言を出さず、「川の防災情報で見る」への案内に切り替える
 *   2. トップのゲスト画面の県ランキングは、取得に失敗しても「読み込み中…」のまま止めない
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

describe("外部の読み込み失敗を失敗画面として見せない", () => {
  it("川カメラのシートに「画像を読み込めませんでした」が無く、失敗時は案内に切り替わる", () => {
    const src = read("components/map/river-camera-sheet.tsx");
    expect(src).not.toMatch(/読み込めませんでした/);
    expect(src).toMatch(/camera\.national && !imageFailed/);
    expect(src).toMatch(/onError=\{\(\) => setImageFailed\(true\)\}/);
  });

  it("ゲスト画面の県ランキングは isError で読み込み中を抜ける", () => {
    const src = read("components/post/post-guest-screen.tsx");
    expect(src).toMatch(/const \{ data, isError \} = trpc\.zukan\.activePrefectures\.useQuery/);
    expect(src).toMatch(/isError\s*\?\s*\[\]/);
  });
});
