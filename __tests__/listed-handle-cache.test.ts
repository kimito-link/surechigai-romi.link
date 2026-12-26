import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveMock = vi.fn();
vi.mock("../modules/encounter/db/prefecture-creator-profiles", () => ({
  resolvePrefectureCreatorProfiles: (...args: unknown[]) => resolveMock(...args),
  toPrefectureCreatorListProfile: (
    user: { name: string | null },
    cached: { twitterUsername?: string; displayName?: string } | null,
  ) => ({
    displayName: cached?.displayName ?? user.name ?? "名無し",
    twitterHandle: cached?.twitterUsername ?? null,
    profileImage: null,
    followersCount: null,
  }),
}));

import { clearListedHandleCache, getListedHandles } from "../modules/encounter/db/listed-handle-cache";

const db = {} as never;
const user = (id: number) => ({ id, name: `u${id}`, openId: `clerk:user_${id}`, shareSlug: null });

describe("getListedHandles（県の図・検索の @ID 照合）", () => {
  beforeEach(() => {
    clearListedHandleCache();
    resolveMock.mockReset();
  });

  it("X API を呼ばない設定で引き、一度引いた人は覚えて聞き直さない", async () => {
    resolveMock.mockImplementation(async (_db: unknown, users: { id: number }[]) =>
      new Map(users.map((u) => [u.id, { twitterUsername: `h${u.id}`, displayName: `d${u.id}` }])),
    );
    const first = await getListedHandles(db, [user(1)], 10, 1000);
    expect(first.get(1)?.twitterHandle).toBe("h1");
    expect(resolveMock.mock.calls[0][2]).toMatchObject({ skipExternalEnrich: true });
    await getListedHandles(db, [user(1)], 10, 2000);
    expect(resolveMock).toHaveBeenCalledTimes(1);
  });

  it("1回に新しく聞くのは上限まで。残りは返さない（次の呼び出しで引く）", async () => {
    resolveMock.mockImplementation(async (_db: unknown, users: { id: number }[]) =>
      new Map(users.map((u) => [u.id, { twitterUsername: `h${u.id}` }])),
    );
    const out = await getListedHandles(db, [user(1), user(2), user(3)], 2, 1000);
    expect(resolveMock.mock.calls[0][1]).toHaveLength(2);
    expect([...out.keys()]).toEqual([1, 2]);
  });

  it("解決が失敗したら覚えない（全員「@ID 無し」にして県の色を消さない）", async () => {
    resolveMock.mockImplementation(async (_db: unknown, users: { id: number }[], opts: { onFailed?: () => void }) => {
      opts.onFailed?.();
      return new Map(users.map((u) => [u.id, null]));
    });
    const out = await getListedHandles(db, [user(1)], 10, 1000);
    expect(out.size).toBe(0);
    resolveMock.mockImplementation(async (_db: unknown, users: { id: number }[]) =>
      new Map(users.map((u) => [u.id, { twitterUsername: "ok" }])),
    );
    const again = await getListedHandles(db, [user(1)], 10, 2000);
    expect(again.get(1)?.twitterHandle).toBe("ok");
  });
});
