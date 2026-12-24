// 日付の入力欄の「今日」は端末の暦で決める（2026-12-23）。
// toISOString().slice(0, 10) は UTC の日付なので、日本では朝9時まで前日になり、写真の取り込みで「今日」を選べなかった。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { localDateKey } from "../lib/date-utils";

describe("localDateKey", () => {
  it("端末の暦の日付を返す（日本の朝8時でも今日）", () => {
    // 端末の時刻で 2026-12-23 08:00 を作る（どの TZ で回しても同じ意味になる）。
    expect(localDateKey(new Date(2026, 11, 23, 8, 0, 0))).toBe("2026-12-23");
    expect(localDateKey(new Date(2026, 0, 5, 0, 30, 0))).toBe("2026-01-05");
  });

  it("写真の取り込みの日付欄は UTC の日付を上限にしない", () => {
    const src = readFileSync("components/photo-import/photo-import-screen.tsx", "utf8");
    expect(src).toContain("max: localDateKey(),");
    expect(src).not.toMatch(/max: new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
  });
});
