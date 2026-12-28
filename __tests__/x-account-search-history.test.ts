/**
 * 端末内の「最近見た人」「最近の検索」（本番 DB には書かない）
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
    multiRemove: vi.fn(async (keys: string[]) => {
      for (const k of keys) store.delete(k);
    }),
  },
}));

import {
  clearRecentSearchHistory,
  loadRecentPeople,
  loadRecentQueries,
  rememberRecentPerson,
  rememberRecentQuery,
} from "../lib/x-account-search-history";

describe("x-account-search-history", () => {
  beforeEach(() => {
    store.clear();
  });

  it("最近見た人を先頭に重ね、同じ @ID は1人にする", async () => {
    await rememberRecentPerson({ id: "1", name: "A", username: "alice", profileImage: "" });
    await rememberRecentPerson({
      id: "2",
      name: "B",
      username: "bob",
      profileImage: "https://x/b.jpg",
    });
    await rememberRecentPerson({ id: "1", name: "A2", username: "Alice", profileImage: "" });
    const people = await loadRecentPeople();
    expect(people.map((p) => p.username)).toEqual(["Alice", "bob"]);
    expect(people[0].name).toBe("A2");
  });

  it("最近見た人のフォロワー数を覚え、無いとき・0 のときは持たない", async () => {
    await rememberRecentPerson({
      id: "1",
      name: "A",
      username: "alice",
      profileImage: "",
      followersCount: 12345,
    });
    await rememberRecentPerson({ id: "2", name: "B", username: "bob", profileImage: "", followersCount: 0 });
    await rememberRecentPerson({ id: "3", name: "C", username: "carol", profileImage: "" });
    const people = await loadRecentPeople();
    expect(people.find((p) => p.username === "alice")?.followersCount).toBe(12345);
    expect(people.find((p) => p.username === "bob")?.followersCount).toBeUndefined();
    expect(people.find((p) => p.username === "carol")?.followersCount).toBeUndefined();
  });

  it("同じ人をあとから押して数が無いときは、前に覚えたフォロワー数と写真を残す", async () => {
    await rememberRecentPerson({
      id: "1",
      name: "A",
      username: "alice",
      profileImage: "https://pbs.twimg.com/profile_images/1/a_400x400.jpg",
      followersCount: 500,
    });
    await rememberRecentPerson({ id: "1", name: "A", username: "alice", profileImage: "" });
    const [alice] = await loadRecentPeople();
    expect(alice.followersCount).toBe(500);
    expect(alice.profileImage).toBe("https://pbs.twimg.com/profile_images/1/a_400x400.jpg");
  });

  it("覚えた足あとの shareSlug は、押したときにサーバーで確かめる手がかりとして読み出す", async () => {
    await rememberRecentPerson({
      id: "1",
      name: "A",
      username: "alice",
      profileImage: "",
      shareSlug: "abc123",
    });
    const [alice] = await loadRecentPeople();
    expect(alice.shareSlug).toBe("abc123");
  });

  it("最近の検索を先頭に重ね、消すと空になる", async () => {
    await rememberRecentQuery("pa");
    await rememberRecentQuery("konta");
    await rememberRecentQuery("pa");
    expect((await loadRecentQueries()).map((q) => q.text)).toEqual(["pa", "konta"]);
    await clearRecentSearchHistory();
    expect(await loadRecentPeople()).toEqual([]);
    expect(await loadRecentQueries()).toEqual([]);
  });
});
