/**
 * 打っている途中のアカウント候補（無料の出どころだけ）。
 *
 * 1. twitter_user_cache（以前引いて覚えている @ID・表示名）
 * 2. kimito.link 登録者（Clerk 部分一致・公開の X 連携）
 *
 * ★公開の県一覧・人数には使わない。本人がさがす欄で打っているときの候補だけ。
 * ★有料の X Search API は呼ばない。
 */
import { eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import { twitterUserCache, userSettings, users } from "../../../drizzle/schema/index.js";
import { isListedInPrefectureDirectory, parseTrailVisibility } from "../core/trail-visibility.js";
import { normalizeTwitterAvatarUrl } from "../../../lib/profile-image.js";
import { isValidShareSlug } from "../../../lib/twitter-username.js";
import { kimitoPersonHref } from "../../../lib/x/person-link.js";
import {
  normalizeSuggestQuery,
  searchKimitoSuggestProfiles,
  type KimitoSuggestDeps,
  type KimitoSuggestRemoteGate,
} from "../../../server/kimito-x-suggest.js";
import {
  ACCOUNT_SUGGEST_LIMIT,
  mergeSuggestCandidates,
  type AccountSuggestCandidate,
} from "../core/account-suggest.js";
import { escapeLikePattern } from "../core/creator-search.js";

type DB = PostgresJsDatabase<typeof schema>;

export type AccountSuggestDeps = {
  searchKimito: (
    query: string,
    gate?: KimitoSuggestRemoteGate,
  ) => Promise<AccountSuggestCandidate[]>;
  listCached: (q: string, limit: number) => Promise<AccountSuggestCandidate[]>;
};

async function listCachedFromDb(db: DB, q: string, limit: number): Promise<AccountSuggestCandidate[]> {
  const pattern = `%${escapeLikePattern(q)}%`;
  const rows = await db
    .select({
      twitterId: twitterUserCache.twitterId,
      twitterUsername: twitterUserCache.twitterUsername,
      displayName: twitterUserCache.displayName,
      profileImage: twitterUserCache.profileImage,
      followersCount: twitterUserCache.followersCount,
    })
    .from(twitterUserCache)
    .where(
      or(
        ilike(twitterUserCache.twitterUsername, pattern),
        ilike(twitterUserCache.displayName, pattern),
      ) as SQL,
    )
    .limit(limit * 2);

  const out: AccountSuggestCandidate[] = [];
  const seen = new Set<string>();
  const qLower = q.toLowerCase();
  for (const row of rows) {
    const username = row.twitterUsername?.replace(/^@/, "").trim();
    if (!username) continue;
    const key = username.toLowerCase();
    if (seen.has(key)) continue;
    if (!key.includes(qLower) && !(row.displayName || "").toLowerCase().includes(qLower)) {
      continue;
    }
    seen.add(key);
    const followers =
      typeof row.followersCount === "number" && row.followersCount > 0
        ? row.followersCount
        : undefined;
    out.push({
      id: row.twitterId || "",
      name: row.displayName?.trim() || username,
      username,
      profileImage: normalizeTwitterAvatarUrl(row.profileImage) ?? row.profileImage ?? "",
      ...(followers != null ? { followersCount: followers } : {}),
      kimitoProfileUrl: kimitoPersonHref(username),
      source: "cache",
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** X / Clerk ログイン利用者（openId = twitter:<id> / clerk:<id>）に足あとページがあれば付ける */
async function attachShareSlugs(
  db: DB,
  candidates: AccountSuggestCandidate[],
  clerkIdByUsername: Map<string, string>,
): Promise<AccountSuggestCandidate[]> {
  const openIdSet = new Set<string>();
  for (const c of candidates) {
    if (c.id) openIdSet.add(`twitter:${c.id}`);
    const clerkId = clerkIdByUsername.get(c.username.toLowerCase());
    if (clerkId) openIdSet.add(`clerk:${clerkId}`);
  }
  const openIds = [...openIdSet];
  if (openIds.length === 0) return candidates;

  const rows = await db
    .select({
      id: users.id,
      openId: users.openId,
      shareSlug: users.shareSlug,
      trailVisibility: userSettings.trailVisibility,
    })
    .from(users)
    .leftJoin(userSettings, eq(userSettings.userId, users.id))
    .where(inArray(users.openId, openIds))
    .limit(50);

  const byOpenId = new Map<string, string>();
  for (const r of rows) {
    if (!isValidShareSlug(r.shareSlug) || !r.openId) continue;
    // 県別一覧に載る「公開」の人だけ足あとページへつなぐ。
    // link（URL を知っている人だけ）・acquaintance・private の人の shareSlug は、さがす候補から渡さない。
    if (!isListedInPrefectureDirectory(parseTrailVisibility(r.trailVisibility))) continue;
    byOpenId.set(r.openId, r.shareSlug);
  }

  return candidates.map((c) => {
    const clerkId = clerkIdByUsername.get(c.username.toLowerCase());
    const slug =
      (clerkId ? byOpenId.get(`clerk:${clerkId}`) : undefined) ??
      (c.id ? byOpenId.get(`twitter:${c.id}`) : undefined) ??
      c.shareSlug ??
      null;
    return { ...c, shareSlug: slug };
  });
}

function defaultDeps(db: DB | null, clerkIdByUsername: Map<string, string>): AccountSuggestDeps {
  return {
    listCached: async (q, limit) => {
      if (!db) return [];
      return listCachedFromDb(db, q, limit);
    },
    searchKimito: async (query, gate) => {
      const profiles = await searchKimitoSuggestProfiles(query, undefined, gate);
      return profiles.map((p) => {
        if (p.clerkUserId) clerkIdByUsername.set(p.username.toLowerCase(), p.clerkUserId);
        return {
          id: p.id,
          name: p.name,
          username: p.username,
          profileImage: p.profileImage,
          ...(typeof p.followersCount === "number" ? { followersCount: p.followersCount } : {}),
          kimitoProfileUrl: p.kimitoProfileUrl,
          source: "kimito" as const,
        };
      });
    },
  };
}

/**
 * 打っている文字から候補を集める。X の有料 Search は呼ばない。
 */
export async function suggestAccounts(
  db: DB | null,
  rawQuery: string,
  options: {
    allowKimitoRemote?: () => boolean;
    deps?: Partial<AccountSuggestDeps> & { kimitoDeps?: KimitoSuggestDeps | null };
  } = {},
): Promise<{ status: "ok" | "invalid"; candidates: AccountSuggestCandidate[] }> {
  const q = normalizeSuggestQuery(rawQuery);
  if (!q) return { status: "invalid", candidates: [] };

  const clerkIdByUsername = new Map<string, string>();
  const deps: AccountSuggestDeps = { ...defaultDeps(db, clerkIdByUsername), ...options.deps };
  const cached = await deps.listCached(q, ACCOUNT_SUGGEST_LIMIT);
  const cachedMerged = mergeSuggestCandidates([cached], ACCOUNT_SUGGEST_LIMIT);
  const kimito =
    cachedMerged.length >= ACCOUNT_SUGGEST_LIMIT
      ? []
      : await deps.searchKimito(q, {
          allowRemote: options.allowKimitoRemote,
        });

  const merged = mergeSuggestCandidates([cachedMerged, kimito], ACCOUNT_SUGGEST_LIMIT);
  const candidates = db ? await attachShareSlugs(db, merged, clerkIdByUsername) : merged;

  return {
    status: "ok",
    candidates,
  };
}
