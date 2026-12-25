import { describe, expect, it, vi } from "vitest";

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
        ],
      }),
    },
  }),
}));

describe("fetchClerkTwitterProfiles の onNoX", () => {
  it("Clerk で見つかって X が無い人だけ onNoX に渡す（「X 未連携」と出すため）", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test_dummy";
    const { fetchClerkTwitterProfiles } = await import("../server/clerk-profile-sync");
    const noX: string[] = [];
    const m = await fetchClerkTwitterProfiles(["clerk:user_x", "clerk:user_apple"], (id) => noX.push(id));
    expect(m.get("clerk:user_x")?.twitterUsername).toBe("yukkurikonta");
    expect(noX).toEqual(["clerk:user_apple"]);
  });
});
