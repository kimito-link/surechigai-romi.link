import { afterEach, describe, expect, it, vi } from "vitest";

const savedKey = process.env.CLERK_SECRET_KEY;
afterEach(() => {
  if (savedKey === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = savedKey;
});

// Clerk の一覧取得だけを差し替える（X 連携あり1人・Apple だけ1人）
vi.mock("@clerk/backend", () => ({
  createClerkClient: () => ({
    users: {
      getUserList: async () => ({
        data: [
          {
            id: "user_x",
            externalAccounts: [{ provider: "oauth_x", username: "yukkurikonta", verification: { status: "verified" } }],
          },
          { id: "user_apple", externalAccounts: [{ provider: "oauth_apple", username: null }] },
          // X をつないだが連携が壊れている人は「X 未連携」ではない（「X アカウント不明」のまま）
          { id: "user_broken_x", externalAccounts: [{ provider: "oauth_x", username: "broken", verification: { status: "expired" } }] },
        ],
      }),
    },
  }),
}));

describe("fetchClerkTwitterProfiles の onNoProfile", () => {
  it("Clerk で見つかって X が無い人だけ noX=true で渡す（「X 未連携」と出すため）", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test_dummy";
    const { fetchClerkTwitterProfiles } = await import("../server/clerk-profile-sync");
    const noX: string[] = [];
    const noProfile: string[] = [];
    const m = await fetchClerkTwitterProfiles(["clerk:user_x", "clerk:user_apple", "clerk:user_broken_x"], (id, isNoX) => {
      noProfile.push(id);
      if (isNoX) noX.push(id);
    });
    expect(m.get("clerk:user_x")?.twitterUsername).toBe("yukkurikonta");
    expect(noX).toEqual(["clerk:user_apple"]);
    // 壊れた X 連携の人も「プロフィール無し」として知らせる（表示名一致の他人の @ID を当てないため）
    expect(noProfile).toEqual(["clerk:user_apple", "clerk:user_broken_x"]);
  });
});
