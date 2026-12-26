/**
 * 打っている途中のアカウント候補（無料の出どころだけ。X の有料 Search は呼ばない）
 */
import { describe, it, expect, vi } from "vitest";
import {
  listPublicSuggestProfiles,
  normalizeSuggestQuery,
  searchKimitoSuggestProfiles,
  toPublicSuggestProfile,
  type KimitoClerkUserLite,
} from "../server/kimito-x-suggest";
import { mergeSuggestCandidates, ACCOUNT_SUGGEST_LIMIT } from "../modules/encounter/core/account-suggest";
import { suggestAccounts } from "../modules/encounter/db/account-suggest";

const NOW = new Date("2026-12-26T03:00:00Z");
const member = (over: Partial<KimitoClerkUserLite> = {}): KimitoClerkUserLite => ({
  username: "yukkurikonta",
  firstName: "ゆっくりこん太",
  imageUrl: "https://img.clerk.com/abc",
  publicMetadata: { followersBaseline: 2, followersBaselineDate: "2026-12-20" },
  externalAccounts: [
    {
      provider: "oauth_x",
      username: "YukkuriKonta",
      providerUserId: "777",
      imageUrl: "https://pbs.twimg.com/profile_images/1/a_normal.jpg",
    },
  ],
  ...over,
});

describe("normalizeSuggestQuery", () => {
  it.each([
    ["pa", "pa"],
    ["@pa", "pa"],
    ["  こん太  ", "こん太"],
    ["https://x.com/yukkurikonta", "yukkurikonta"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeSuggestQuery(input)).toBe(expected);
  });

  it.each(["", "a", "x".repeat(33), null, 1])("短すぎ・長すぎ・不正は null", (input) => {
    expect(normalizeSuggestQuery(input)).toBeNull();
  });
});

describe("listPublicSuggestProfiles / searchKimitoSuggestProfiles", () => {
  it("公開の X 連携だけ候補にする", () => {
    const list = listPublicSuggestProfiles(member(), NOW);
    expect(list).toHaveLength(1);
    expect(list[0].username).toBe("YukkuriKonta");
    expect(
      listPublicSuggestProfiles(
        member({ publicMetadata: { publicPageSettings: { visibility: "private" } } }),
        NOW,
      ),
    ).toHaveLength(0);
    expect(
      listPublicSuggestProfiles(
        member({
          externalAccounts: [
            {
              provider: "oauth_x",
              username: "BrokenLink",
              providerUserId: "999",
              verification: { status: "unverified" },
            },
          ],
        }),
        NOW,
      ),
    ).toHaveLength(0);
  });

  it("Clerk の部分一致から @ID・表示名に合う人だけ返す（X API は呼ばない）", async () => {
    const listByQuery = vi.fn(async () => [
      member(),
      member({
        username: "other",
        firstName: "別人",
        externalAccounts: [
          { provider: "oauth_x", username: "no_match_here", providerUserId: "1" },
        ],
      }),
    ]);
    const found = await searchKimitoSuggestProfiles("konta", {
      listByQuery,
      now: () => NOW.getTime(),
    });
    expect(listByQuery).toHaveBeenCalledWith("konta");
    expect(found.map((p) => p.username)).toEqual(["YukkuriKonta"]);
  });
});

describe("suggestAccounts / merge", () => {
  it("キャッシュと kimito 候補をまとめて返す", async () => {
    const result = await suggestAccounts(null, "pa", {
      deps: {
        listCached: async () => [
          {
            id: "1",
            name: "キャッシュの人",
            username: "cached_pa",
            profileImage: "https://example.com/a.jpg",
            source: "cache",
          },
        ],
        searchKimito: async () => {
          const p = toPublicSuggestProfile(member(), "yukkurikonta", NOW)!;
          return [
            {
              id: p.id,
              name: p.name,
              username: p.username,
              profileImage: p.profileImage,
              kimitoProfileUrl: p.kimitoProfileUrl,
              source: "kimito" as const,
            },
          ];
        },
      },
    });
    expect(result.status).toBe("ok");
    expect(result.candidates.map((c) => c.username)).toEqual(["cached_pa", "YukkuriKonta"]);
    expect(result.candidates.length).toBeLessThanOrEqual(ACCOUNT_SUGGEST_LIMIT);
  });

  it("キャッシュだけで上限件数に達しても kimito.link 登録者を読み、同じ @ID のフォロワー数を補う", async () => {
    const searchKimito = vi.fn(async () => [
      {
        id: "k",
        name: "人1",
        username: "PA_USER_1",
        profileImage: "",
        followersCount: 88,
        source: "kimito" as const,
      },
    ]);
    const fullCache = Array.from({ length: ACCOUNT_SUGGEST_LIMIT }, (_, i) => ({
      id: String(i + 1),
      name: `人${i + 1}`,
      username: `pa_user_${i + 1}`,
      profileImage: "",
      source: "cache" as const,
    }));
    const result = await suggestAccounts(null, "pa", {
      deps: {
        listCached: async () => fullCache,
        searchKimito,
      },
    });
    expect(result.status).toBe("ok");
    expect(result.candidates).toHaveLength(ACCOUNT_SUGGEST_LIMIT);
    expect(searchKimito).toHaveBeenCalledTimes(1);
    expect(result.candidates[0].followersCount).toBe(88);
  });

  it("2文字未満は invalid", async () => {
    const result = await suggestAccounts(null, "a", {
      deps: {
        listCached: async () => [],
        searchKimito: async () => [],
      },
    });
    expect(result).toEqual({ status: "invalid", candidates: [], kimitoUnavailable: false });
  });

  it("同じ @ID の候補は、先の候補に無いフォロワー数と写真をあとの候補から補う", () => {
    const merged = mergeSuggestCandidates([
      [
        {
          id: "1",
          name: "A",
          username: "PaUser",
          profileImage: "",
          source: "cache",
        },
      ],
      [
        {
          id: "1",
          name: "A2",
          username: "pauser",
          profileImage: "https://pbs.twimg.com/profile_images/1/a_400x400.jpg",
          followersCount: 321,
          source: "kimito",
        },
      ],
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].name).toBe("A");
    expect(merged[0].followersCount).toBe(321);
    expect(merged[0].profileImage).toBe("https://pbs.twimg.com/profile_images/1/a_400x400.jpg");
  });

  it("上限に達したあとに来る同じ @ID の候補でも、フォロワー数を補う", () => {
    const cached = Array.from({ length: 8 }, (_, i) => ({
      id: String(i + 1),
      name: `人${i + 1}`,
      username: `pa_user_${i + 1}`,
      profileImage: "",
      source: "cache" as const,
    }));
    const merged = mergeSuggestCandidates([
      cached,
      [
        {
          id: "k",
          name: "人1",
          username: "PA_USER_1",
          profileImage: "",
          followersCount: 77,
          source: "kimito",
        },
      ],
    ]);
    expect(merged).toHaveLength(8);
    expect(merged[0].followersCount).toBe(77);
  });

  it("同じ @ID は1件にまとめる", () => {
    const merged = mergeSuggestCandidates([
      [
        {
          id: "1",
          name: "A",
          username: "PaUser",
          profileImage: "",
          source: "cache",
        },
      ],
      [
        {
          id: "1",
          name: "A2",
          username: "pauser",
          profileImage: "",
          source: "kimito",
        },
      ],
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].username).toBe("PaUser");
  });
});
