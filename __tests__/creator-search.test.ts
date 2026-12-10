import { describe, expect, it } from "vitest";
import {
  CREATOR_SEARCH_MAX_QUERY,
  escapeLikePattern,
  normalizeCreatorSearchQuery,
  textMatchesQuery,
} from "../modules/encounter/core/creator-search";

describe("normalizeCreatorSearchQuery", () => {
  it("先頭の @ と空白を落として小文字にする", () => {
    expect(normalizeCreatorSearchQuery("  @Kimito_Link ")).toBe("kimito_link");
    expect(normalizeCreatorSearchQuery("＠kimito")).toBe("kimito");
  });
  it("全角英数を半角にそろえる", () => {
    expect(normalizeCreatorSearchQuery("ＫＩＭＩＴＯ＿１")).toBe("kimito_1");
  });
  it("日本語の地名はそのまま", () => {
    expect(normalizeCreatorSearchQuery("渋谷区")).toBe("渋谷区");
  });
  it("空・@だけは null", () => {
    expect(normalizeCreatorSearchQuery("")).toBeNull();
    expect(normalizeCreatorSearchQuery("  @ ")).toBeNull();
    expect(normalizeCreatorSearchQuery(undefined)).toBeNull();
  });
  it("長すぎる入力は上限で切る", () => {
    expect(normalizeCreatorSearchQuery("a".repeat(100))).toHaveLength(CREATOR_SEARCH_MAX_QUERY);
  });
});

describe("escapeLikePattern", () => {
  it("% _ \\ を逃がす（X の ID の _ がワイルドカードにならない）", () => {
    expect(escapeLikePattern("a_b%c\\d")).toBe("a\\_b\\%c\\\\d");
  });
});

describe("textMatchesQuery", () => {
  it("部分一致・大文字小文字を無視", () => {
    expect(textMatchesQuery("Shibuya", "shib")).toBe(true);
    expect(textMatchesQuery("東京都渋谷区", "渋谷")).toBe(true);
    expect(textMatchesQuery(null, "a")).toBe(false);
  });
});

describe("最近の足あとの範囲", () => {
  it("24時間→7日→30日の順に広げる", async () => {
    const { CREATOR_SEARCH_RECENT_WINDOWS_DAYS, recentWindowMs } = await import(
      "../modules/encounter/core/creator-search"
    );
    expect([...CREATOR_SEARCH_RECENT_WINDOWS_DAYS]).toEqual([1, 7, 30]);
    expect(recentWindowMs(1)).toBe(86_400_000);
  });
});
