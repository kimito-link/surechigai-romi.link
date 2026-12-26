/**
 * ストアに新しい版が出たら古い版のアプリに更新を促す（2026-12-22 りんくさん依頼）。
 * 基準はストアで入手できる版だけ。審査中の版・取れないときは出さない。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  MINIMUM_SUPPORTED_VERSION,
  UPDATE_SNOOZE_MS,
  compareVersions,
  decideStoreUpdate,
  parseItunesLookupVersion,
  parsePlayPageVersion,
  readDismissed,
  readStoreLatest,
  releaseNoteHeadline,
  pendingStoreUpdate,
  pendingUpdateTodoCopy,
  storeAppUrl,
  storeUpdateCopy,
} from "@/shared/store-update";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const NOW = Date.UTC(2026, 11, 22);

const decide = (over: Partial<Parameters<typeof decideStoreUpdate>[0]> = {}) =>
  decideStoreUpdate({ current: "1.0.3", latest: "1.0.4", minimum: null, dismissed: null, now: NOW, ...over });

describe("版の比較", () => {
  it("数字として比べる", () => {
    expect(compareVersions("1.0.10", "1.0.9")).toBeGreaterThan(0);
    expect(compareVersions("1.1", "1.0.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.0.2", "1.0.3")).toBeLessThan(0);
  });
});

describe("ストアの版を読む", () => {
  it("iTunes lookup: 公開済みの版を読み、未公開(0件)は null", () => {
    expect(parseItunesLookupVersion({ resultCount: 1, results: [{ version: "1.0.3" }] })).toBe("1.0.3");
    expect(parseItunesLookupVersion({ resultCount: 0, results: [] })).toBeNull();
    expect(parseItunesLookupVersion(null)).toBeNull();
  });

  it("Play の作品ページに埋め込まれた版を読み、形式が変われば null", () => {
    expect(parsePlayPageVersion('foo,[[["1.0.3"]],[[[35,"15"]]]')).toBe("1.0.3");
    expect(parsePlayPageVersion("<html>no version</html>")).toBeNull();
  });

  it("API 応答の形が崩れていたら null", () => {
    expect(readStoreLatest({ ok: true, ios: "1.0.4", android: null, notes: { ios: "地図が速い" } })).toEqual({
      ios: "1.0.4",
      android: null,
      notes: { ios: "地図が速い", android: null },
    });
    expect(readStoreLatest({ ok: false })).toBeNull();
    expect(readStoreLatest({ ok: true, ios: "<script>", android: 3, notes: { ios: "<b>x</b>" } })).toEqual({
      ios: null,
      android: null,
      notes: { ios: null, android: null },
    });
  });

  it("リリースノートから「何が良くなったか」の一言を取る（こまかな直しは飛ばす）", () => {
    const notes = "・こまかな直し\n　表示を直しました。\n\n・どの画面からでもチェックイン\n　右下にボタンを置きました。";
    expect(releaseNoteHeadline(notes)).toBe("どの画面からでもチェックイン");
    expect(releaseNoteHeadline("バグを直しました。")).toBe("バグを直しました。");
    expect(releaseNoteHeadline("")).toBeNull();
    expect(releaseNoteHeadline(undefined)).toBeNull();
    expect(releaseNoteHeadline(`・${"あ".repeat(60)}`)?.length).toBe(40);
  });

  it("いまのリリースノートの一言が、更新のお知らせに切れずに載る（40字以内・こまかな直しではない）", () => {
    const headline = releaseNoteHeadline(read("release-notes/CURRENT-ja.txt"));
    expect(headline).toBeTruthy();
    expect(headline!.endsWith("…")).toBe(false);
    // api/app-latest が返した一言を、アプリ側の読み取りがそのまま受け取れること
    expect(readStoreLatest({ ok: true, ios: "9.9.9", android: "9.9.9", notes: { ios: headline, android: headline } })?.notes.ios).toBe(
      headline,
    );
  });
});

describe("案内を出すか", () => {
  it("ストアの版が新しければ出す", () => {
    expect(decide()).toEqual({ show: true, latest: "1.0.4", force: false });
  });

  it("審査中（ストアはまだ旧版）・同じ版・取れないときは出さない", () => {
    expect(decide({ current: "1.0.4", latest: "1.0.3" })).toEqual({ show: false });
    expect(decide({ current: "1.0.4", latest: "1.0.4" })).toEqual({ show: false });
    expect(decide({ latest: null })).toEqual({ show: false });
    expect(decide({ current: undefined })).toEqual({ show: false });
  });

  it("「あとで」は同じ版について3日間だけ止める。次の版が出たらすぐ出す", () => {
    const dismissed = { version: "1.0.4", at: NOW - 1000 };
    expect(decide({ dismissed })).toEqual({ show: false });
    expect(decide({ dismissed: { version: "1.0.4", at: NOW - UPDATE_SNOOZE_MS - 1 } }).show).toBe(true);
    expect(decide({ dismissed, latest: "1.0.5" }).show).toBe(true);
  });

  it("最低版より古ければ「あとで」を無視して出す", () => {
    const dismissed = { version: "1.0.4", at: NOW };
    expect(decide({ minimum: "1.0.4", dismissed })).toEqual({ show: true, latest: "1.0.4", force: true });
  });

  it("普段は最低版を設けない（任意の更新）", () => {
    expect(MINIMUM_SUPPORTED_VERSION).toEqual({ ios: null, android: null });
  });

  it("保存した「あとで」が壊れていても落ちない", () => {
    expect(readDismissed("{")).toBeNull();
    expect(readDismissed(JSON.stringify({ version: "1.0.4", at: 1 }))).toEqual({ version: "1.0.4", at: 1 });
  });
});

describe("文言と開く先", () => {
  it("ストア名と版と「何が良くなったか」を出す。旧仮名「すれ違ひ」", () => {
    const ios = storeUpdateCopy("ios", "1.0.4", false, "どの画面からでもチェックイン");
    expect(ios.body).toContain("App Store");
    expect(ios.body).toContain("1.0.4");
    expect(ios.body).toContain("すれ違ひ通信");
    expect(ios.body).toContain("良くなったこと: どの画面からでもチェックイン");
    expect(storeUpdateCopy("ios", "1.0.4", false).body).toContain("新しい機能や直しが入っています");
    expect(storeUpdateCopy("android", "1.0.4", false).body).toContain("Google Play");
  });

  it("ストアアプリを直接開く", () => {
    const ids = { ascAppId: "6796909175", playPackageName: "com.kimito.link.surechigai" };
    expect(storeAppUrl("ios", ids)).toBe("itms-apps://apps.apple.com/app/id6796909175");
    expect(storeAppUrl("android", ids)).toBe("market://details?id=com.kimito.link.surechigai");
  });

  it("起動時・前面復帰の経路に入っている", () => {
    expect(read("lib/notifications/native-update-notice.ts")).toContain("checkNativeStoreUpdate");
    expect(read("lib/notifications/native-store-update.ts")).toContain("STORE_LATEST_URL");
    expect(read("api/app-latest.ts")).toContain("itunes.apple.com/lookup");
  });
});

describe("ヘッダーの「やること」（2026-12-25 りんくさん）", () => {
  const base = { platform: "ios" as const, current: "1.0.4", latest: "1.0.5", note: "戻るボタン", minimum: null };

  it("古い版なら残す。「あとで」に関係なく出る", () => {
    expect(pendingStoreUpdate(base)).toEqual({ platform: "ios", current: "1.0.4", latest: "1.0.5", note: "戻るボタン", force: false });
  });

  it("最新版・審査中の新しい版・Web・版が読めないときは出さない", () => {
    expect(pendingStoreUpdate({ ...base, current: "1.0.5" })).toBeNull();
    expect(pendingStoreUpdate({ ...base, current: "1.0.6" })).toBeNull();
    expect(pendingStoreUpdate({ ...base, platform: null })).toBeNull();
    expect(pendingStoreUpdate({ ...base, latest: null })).toBeNull();
  });

  it("文言は「すれ違ひ通信をバージョンアップしてください」と良くなったこと", () => {
    const copy = pendingUpdateTodoCopy(pendingStoreUpdate(base)!);
    expect(copy.title).toBe("すれ違ひ通信をバージョンアップしてください");
    expect(copy.body).toContain("App Store に 1.0.5");
    expect(copy.body).toContain("いまは 1.0.4");
    expect(copy.body).toContain("良くなったこと: 戻るボタン");
    expect(copy.action).toBe("更新する");
  });
});
