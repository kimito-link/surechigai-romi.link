import { describe, expect, it } from "vitest";
import { formatFollowers, normalizeXUsername, xProfileHref } from "../lib/x/person-link";
import { buildCreatorXUrl } from "../modules/event/api/creator-x-url";

// 人の表示（2026-12-23 りんく「押すと、その人のアカウントに直接飛べるようにする」）。
// 正本: web-ios-android templates/person-chip/person-link.mjs。X の URL は lib/x/person-link.ts だけで組む。
describe("person-link（人の札と X への直リンク）", () => {
  it("x.com に統一し、@ は外し、正しくない名前はリンクにしない", () => {
    expect(xProfileHref("@kimito_link")).toBe("https://x.com/kimito_link");
    expect(xProfileHref("../evil")).toBeNull();
    expect(xProfileHref(null)).toBeNull();
    expect(normalizeXUsername("x".repeat(16))).toBeNull();
  });
  it("フォロワー数は分かるときだけ文字にする", () => {
    expect(formatFollowers(1234)).toBe("フォロワー 1,234人");
    expect(formatFollowers(23456)).toBe("フォロワー 2.3万人");
    expect(formatFollowers(0)).toBe("フォロワー 0人");
    expect(formatFollowers(null)).toBeNull();
    expect(formatFollowers(Number.NaN)).toBeNull();
  });
  it("主催者の X も同じ部品で組む（ID しか無いときは i/user のまま）", () => {
    expect(buildCreatorXUrl("@host_a")).toBe("https://x.com/host_a");
    expect(buildCreatorXUrl(null, "123")).toBe("https://x.com/i/user/123");
  });
});

describe("見張り: 画面で X の URL を直に組んでいない（キットの lint CHECK 44 と同じ判定）", () => {
  it("person-link.ts の外で x.com / twitter.com のプロフィール URL を組んでいない", async () => {
    const { personDisplayReport } = await import("../scripts/check-person-display.mjs");
    const r = personDisplayReport(process.cwd());
    expect(r.status, r.detail).not.toBe("fail");
    expect(r.detail).toContain("lib/x/person-link.ts");
  });
});
