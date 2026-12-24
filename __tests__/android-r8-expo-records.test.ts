import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 2026-12-24: R8 が Expo のレコードの目印 @Field の名前を変え、SecureStoreOptions への変換が
 * NPE になって、Play の 1.0.4（versionCode 609）が起動画面で止まった（moto g64y で確認）。
 * アプリは落ちないので android-r8-probe の起動確認では見えない。keep ルールが消えたらここで止める。
 */
describe("Android R8: Expo のレコードの目印を残す", () => {
  const src = readFileSync(path.join(__dirname, "..", "app.config.ts"), "utf8");

  it("R8 が有効なまま", () => {
    expect(src).toMatch(/enableMinifyInReleaseBuilds:\s*true/);
  });

  it.each(["expo.modules.kotlin.records.Field", "expo.modules.kotlin.records.Required"])(
    "%s を keep している",
    (name) => {
      expect(src).toContain(`-keep @interface ${name}`);
    },
  );
});
