import { describe, expect, it, vi } from "vitest";

vi.mock("expo-constants", () => ({ default: { expoConfig: { version: "1.0.3" } } }));
vi.mock("react-native", () => ({ Linking: { openURL: vi.fn() }, Platform: { OS: "ios" } }));

import config from "../public/app-update.json";
import { compareVersions, decideStoreUpdate, installedVersion } from "@/lib/app-update/store-update";

const withNote = { ...config, releases: [{ version: "1.0.4", note: "道の状況をみんなに知らせられます。" }] };

describe("ストアでの更新の案内（りんくの全アプリ共通ルール 2026-12-22）", () => {
  it("版は数字として比べる", () => {
    expect(compareVersions("1.0.10", "1.0.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
  });

  it("入っている版はバイナリの版", () => {
    expect(installedVersion()).toBe("1.0.3");
  });

  it("古い版では一言つきで出す", () => {
    expect(decideStoreUpdate("ios", "1.0.3", "1.0.4", withNote, null)).toEqual({
      kind: "optional",
      dismissKey: "ios:1.0.4",
      note: "道の状況をみんなに知らせられます。",
    });
  });

  it("最新版・審査中（公開版がまだ古い）・確認失敗では出さない", () => {
    expect(decideStoreUpdate("ios", "1.0.4", "1.0.4", config, null)).toBeNull();
    expect(decideStoreUpdate("ios", "1.0.4", "1.0.3", config, null)).toBeNull();
    expect(decideStoreUpdate("ios", "1.0.3", null, config, null)).toBeNull();
  });

  it("「あとで」で閉じた版は出さない。次の版はまた出す", () => {
    expect(decideStoreUpdate("ios", "1.0.3", "1.0.4", config, "ios:1.0.4")).toBeNull();
    expect(decideStoreUpdate("ios", "1.0.3", "1.0.5", config, "ios:1.0.4")).not.toBeNull();
  });

  it("更新必須は minimumVersion を入れたときだけ（閉じた印があっても出す）", () => {
    const strict = { ...config, minimumVersion: { ios: "1.0.4", android: null } };
    expect(decideStoreUpdate("ios", "1.0.3", "1.0.4", strict, "ios:1.0.4")?.kind).toBe("required");
  });

  it("設定: ふだんは必須を入れず、Android は Play の公開を確かめるまで空", () => {
    expect(config.minimumVersion).toEqual({ ios: null, android: null });
    expect(config.androidLiveVersion).toBeNull();
  });
});
