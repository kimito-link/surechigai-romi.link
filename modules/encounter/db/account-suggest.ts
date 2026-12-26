/**
 * 打っている途中のアカウント候補（無料の出どころだけ）。
 *
 * 1. twitter_user_cache（以前引いて覚えている @ID・表示名）
 * 2. kimito.link 登録者（Clerk 部分一致・公開の X 連携）
 *
 * ★公開の県一覧・人数には使わない。本人がさがす欄で打っているときの候補だけ。
 * ★有料の X Search API は呼ばない。
 */
import { eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import { blocks, twitterFollowStatus, twitterUserCache, userSettings, users } from "../../../drizzle/schema/index.js";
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
  const rows =
    openIds.length === 0
      ? []
      : await db
          .select({
            id: users.id,
            openId: users.openId,
            shareSlug: users.shareSlug,
            isSuspended: users.isSuspended,
            trailVisibility: userSettings.trailVisibility,
          })
          .from(users)
          .leftJoin(userSettings, eq(userSettings.userId, users.id))
          .where(inArray(users.openId, openIds))
          .limit(50);

  const byOpenId = new Map<string, string>();
  for (const r of rows) {
    if (!isValidShareSlug(r.shareSlug) || !r.openId) continue;
    // 停止中の人の足あとへは案内しない（さがすの検索結果も停止中の人は出していない）
    if (r.isSuspended) continue;
    // 県別一覧に載る「公開」の人だけ足あとページへつなぐ。
    // link（URL を知っている人だけ）・acquaintance・private の人の shareSlug は、さがす候補から渡さない。
    if (!isListedInPrefectureDirectory(parseTrailVisibility(r.trailVisibility))) continue;
    byOpenId.set(r.openId, r.shareSlug);
  }

  // Clerk で入った人（openId が clerk:…）は、Clerk を読まないと openId と @ID が結び付かない。
  // キャッシュだけで候補が上限に達したときや Clerk の上限に当たったときは Clerk を読まないことがあるので、
  // 本人の X ログイン記録（twitter_follow_status の本人の X ID・@ID）から DB だけで結び付ける。
  const byLoginRecord = await slugsByOwnXLoginRecord(db, candidates);

  return candidates.map((c) => {
    const clerkId = clerkIdByUsername.get(c.username.toLowerCase());
    const slug =
      (clerkId ? byOpenId.get(`clerk:${clerkId}`) : undefined) ??
      (c.id ? byOpenId.get(`twitter:${c.id}`) : undefined) ??
      byLoginRecord.get(c.username.toLowerCase()) ??
      c.shareSlug ??
      null;
    return { ...c, shareSlug: slug };
  });
}

/**
 * 本人の X ログイン記録から、候補の @ID ごとに足あとページの shareSlug を引く（DB だけ。Clerk・X API は呼ばない）。
 * 公開の足あとで、停止していない人だけ。同じ @ID が複数の利用者に結び付くときは、別人の足あとへ案内しないよう付けない。
 */
async function slugsByOwnXLoginRecord(
  db: DB,
  candidates: AccountSuggestCandidate[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const names = [...new Set(candidates.map((c) => c.username.toLowerCase()).filter(Boolean))];
  if (names.length === 0) return out;

  // このテーブルは相手（targetTwitterId）ごとに行があるので、利用者と @ID の組で重複を除いて全部読む。
  // 件数で切ると、同じ @ID の別の利用者の行が落ちて「1人だけ」と誤り、別人の足あとを付けうる。
  const records = await db
    .selectDistinct({
      userId: twitterFollowStatus.userId,
      twitterUsername: twitterFollowStatus.twitterUsername,
    })
    .from(twitterFollowStatus)
    .where(inArray(sql<string>`lower(${twitterFollowStatus.twitterUsername})`, names));
  if (records.length === 0) return out;

  const userIds = [...new Set(records.map((r) => r.userId))];
  const rows = await db
    .select({
      id: users.id,
      shareSlug: users.shareSlug,
      isSuspended: users.isSuspended,
      trailVisibility: userSettings.trailVisibility,
    })
    .from(users)
    .leftJoin(userSettings, eq(userSettings.userId, users.id))
    .where(inArray(users.id, userIds));
  const slugByUserId = new Map<number, string>();
  for (const r of rows) {
    if (r.isSuspended) continue;
    if (!isValidShareSlug(r.shareSlug)) continue;
    if (!isListedInPrefectureDirectory(parseTrailVisibility(r.trailVisibility))) continue;
    slugByUserId.set(r.id, r.shareSlug);
  }

  const usersByName = new Map<string, Set<number>>();
  for (const rec of records) {
    const key = rec.twitterUsername?.replace(/^@/, "").trim().toLowerCase();
    if (!key) continue;
    const set = usersByName.get(key) ?? new Set<number>();
    set.add(rec.userId);
    usersByName.set(key, set);
  }
  for (const [key, ids] of usersByName) {
    if (ids.size !== 1) continue;
    const slug = slugByUserId.get([...ids][0]);
    if (slug) out.set(key, slug);
  }
  return out;
}

/**
 * 候補の @ID ごとに、このアプリの利用者 id を集める（DB だけ）。
 * openId の twitter:<X の数値ID>、Clerk を読んだときの clerk:<id>、本人の X ログイン記録の @ID を使う。
 */
async function appUserIdsByCandidate(
  db: DB,
  candidates: AccountSuggestCandidate[],
  clerkIdByUsername: Map<string, string>,
): Promise<Map<string, Set<number>>> {
  const out = new Map<string, Set<number>>();
  const add = (username: string, userId: number) => {
    const key = username.toLowerCase();
    const set = out.get(key) ?? new Set<number>();
    set.add(userId);
    out.set(key, set);
  };
  const openIdToNames = new Map<string, string[]>();
  const link = (openId: string, username: string) => {
    openIdToNames.set(openId, [...(openIdToNames.get(openId) ?? []), username]);
  };
  for (const c of candidates) {
    if (c.id) link(`twitter:${c.id}`, c.username);
    const clerkId = clerkIdByUsername.get(c.username.toLowerCase());
    if (clerkId) link(`clerk:${clerkId}`, c.username);
  }
  const openIds = [...openIdToNames.keys()];
  if (openIds.length > 0) {
    const rows = await db
      .select({ id: users.id, openId: users.openId })
      .from(users)
      .where(inArray(users.openId, openIds))
      .limit(100);
    for (const r of rows) {
      for (const name of openIdToNames.get(r.openId) ?? []) add(name, r.id);
    }
  }
  const names = [...new Set(candidates.map((c) => c.username.toLowerCase()).filter(Boolean))];
  if (names.length > 0) {
    // 相手ごとに行があるので、利用者と @ID の組で重複を除いて全部読む（件数で切ると停止中・ブロックの相手を見落とす）
    const records = await db
      .selectDistinct({
        userId: twitterFollowStatus.userId,
        twitterUsername: twitterFollowStatus.twitterUsername,
      })
      .from(twitterFollowStatus)
      .where(inArray(sql<string>`lower(${twitterFollowStatus.twitterUsername})`, names));
    for (const rec of records) {
      const key = rec.twitterUsername?.replace(/^@/, "").trim().toLowerCase();
      if (key) add(key, rec.userId);
    }
  }
  return out;
}

/**
 * 停止中の人と、見ている人とブロック関係にある人を候補から外す（さがすの検索結果と同じ扱い）。
 * このアプリの利用者と結び付かない候補（覚えている @ID だけ）はそのまま残す。
 */
async function dropHiddenCandidates(
  db: DB,
  candidates: AccountSuggestCandidate[],
  clerkIdByUsername: Map<string, string>,
  viewerUserId: number | undefined,
): Promise<AccountSuggestCandidate[]> {
  if (candidates.length === 0) return candidates;
  const idsByName = await appUserIdsByCandidate(db, candidates, clerkIdByUsername);
  const allIds = [...new Set([...idsByName.values()].flatMap((s) => [...s]))];
  if (allIds.length === 0) return candidates;

  const hidden = new Set<number>();
  const flags = await db
    .select({ id: users.id, isSuspended: users.isSuspended })
    .from(users)
    .where(inArray(users.id, allIds));
  for (const r of flags) if (r.isSuspended) hidden.add(r.id);

  if (viewerUserId != null) {
    const blockRows = await db
      .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
      .from(blocks)
      .where(or(eq(blocks.blockerId, viewerUserId), eq(blocks.blockedId, viewerUserId)));
    for (const b of blockRows) {
      hidden.add(b.blockerId === viewerUserId ? b.blockedId : b.blockerId);
    }
  }
  if (hidden.size === 0) return candidates;
  return candidates.filter((c) => {
    const ids = idsByName.get(c.username.toLowerCase());
    if (!ids) return true;
    return ![...ids].some((id) => hidden.has(id));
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
    /** ログインしている見ている人。ブロック関係の相手を候補から外すのに使う */
    viewerUserId?: number;
  } = {},
): Promise<{
  status: "ok" | "invalid";
  candidates: AccountSuggestCandidate[];
  /** kimito.link 登録者（Clerk）を読めなかった。候補が空のとき「読み込めなかった」と伝えるのに使う */
  kimitoUnavailable: boolean;
}> {
  const q = normalizeSuggestQuery(rawQuery);
  if (!q) return { status: "invalid", candidates: [], kimitoUnavailable: false };

  const clerkIdByUsername = new Map<string, string>();
  const deps: AccountSuggestDeps = { ...defaultDeps(db, clerkIdByUsername), ...options.deps };
  const cached = await deps.listCached(q, ACCOUNT_SUGGEST_LIMIT);
  const cachedMerged = mergeSuggestCandidates([cached], ACCOUNT_SUGGEST_LIMIT);
  // キャッシュだけで上限に達しても kimito.link 登録者を読み、同じ @ID の人のフォロワー数・写真と、
  // Clerk で入った人の足あとページを補う。読むときも IP ごとの上限は同じように効く。
  let kimitoUnavailable = false;
  const kimito = await deps.searchKimito(q, {
    allowRemote: options.allowKimitoRemote,
    onUnavailable: () => {
      kimitoUnavailable = true;
    },
  });

  const merged = mergeSuggestCandidates([cachedMerged, kimito], ACCOUNT_SUGGEST_LIMIT);
  const attached = db ? await attachShareSlugs(db, merged, clerkIdByUsername) : merged;
  const candidates = db
    ? await dropHiddenCandidates(db, attached, clerkIdByUsername, options.viewerUserId)
    : attached;

  return {
    status: "ok",
    candidates,
    kimitoUnavailable,
  };
}

/**
 * 「最近見た人」を押したときの行き先。端末に覚えた頃の足あとページ（shareSlug）をそのまま使わず、いまの DB で確かめる。
 * - 覚えた shareSlug があれば、その持ち主がいまも公開の足あとで、停止中でもブロック関係でもないときだけ返す。
 * - 無ければ、@ID から候補と同じやり方（DB だけ）で公開の足あとページを探す。
 * 足あとを公開から変えた人・停止中の人の古い行き先は返さない。Clerk・X API は呼ばない。
 */
export async function resolveRecentPersonTrail(
  db: DB | null,
  input: { username: string; shareSlug?: string | null },
  viewerUserId?: number,
): Promise<{ shareSlug: string | null }> {
  if (!db) return { shareSlug: null };
  const username = normalizeSuggestQuery(input.username);
  if (!username) return { shareSlug: null };

  const blocked = new Set<number>();
  if (viewerUserId != null) {
    const blockRows = await db
      .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
      .from(blocks)
      .where(or(eq(blocks.blockerId, viewerUserId), eq(blocks.blockedId, viewerUserId)));
    for (const b of blockRows) {
      blocked.add(b.blockerId === viewerUserId ? b.blockedId : b.blockerId);
    }
  }

  const stored = input.shareSlug ?? null;
  if (isValidShareSlug(stored)) {
    const rows = await db
      .select({
        id: users.id,
        shareSlug: users.shareSlug,
        isSuspended: users.isSuspended,
        trailVisibility: userSettings.trailVisibility,
      })
      .from(users)
      .leftJoin(userSettings, eq(userSettings.userId, users.id))
      .where(eq(users.shareSlug, stored))
      .limit(1);
    const owner = rows[0];
    if (
      owner &&
      !owner.isSuspended &&
      !blocked.has(owner.id) &&
      isListedInPrefectureDirectory(parseTrailVisibility(owner.trailVisibility))
    ) {
      return { shareSlug: stored };
    }
    return { shareSlug: null };
  }

  const cached = await db
    .select({ twitterId: twitterUserCache.twitterId, twitterUsername: twitterUserCache.twitterUsername })
    .from(twitterUserCache)
    .where(sql`lower(${twitterUserCache.twitterUsername}) = ${username.toLowerCase()}`)
    .limit(1);
  const candidate: AccountSuggestCandidate = {
    id: cached[0]?.twitterId || "",
    name: username,
    username,
    profileImage: "",
    source: "cache",
  };
  const idsByName = await appUserIdsByCandidate(db, [candidate], new Map());
  const ids = idsByName.get(username.toLowerCase());
  if (ids && [...ids].some((id) => blocked.has(id))) return { shareSlug: null };
  const slug = (await slugsByOwnXLoginRecord(db, [candidate])).get(username.toLowerCase()) ?? null;
  if (slug) return { shareSlug: slug };

  // X でログインした人（openId = twitter:<id>）は、覚えている @ID の X の数値 ID から引ける
  if (candidate.id) {
    const rows = await db
      .select({
        id: users.id,
        shareSlug: users.shareSlug,
        isSuspended: users.isSuspended,
        trailVisibility: userSettings.trailVisibility,
      })
      .from(users)
      .leftJoin(userSettings, eq(userSettings.userId, users.id))
      .where(eq(users.openId, `twitter:${candidate.id}`))
      .limit(1);
    const owner = rows[0];
    if (
      owner &&
      !owner.isSuspended &&
      !blocked.has(owner.id) &&
      isValidShareSlug(owner.shareSlug) &&
      isListedInPrefectureDirectory(parseTrailVisibility(owner.trailVisibility))
    ) {
      return { shareSlug: owner.shareSlug };
    }
  }
  return { shareSlug: null };
}
