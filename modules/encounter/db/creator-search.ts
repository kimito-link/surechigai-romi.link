/**
 * さがす画面の「人をさがす」検索（2026-12-10）。
 *
 * 出す人の条件は都道府県一覧（getCreatorsByPrefecture）と同じにそろえる:
 *   停止中でない・ブロック関係でない・軌跡を一覧に出す設定・他人に見せる足あとがある。
 * そのうえで、検索語（X の ID・表示名・市区町村／都道府県）と属性で絞り込む。
 * 検索語も属性も無いときは、直近24時間に足あとを残した人を新しい順に出す。
 */
import { and, eq, gte, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  blocks,
  locations,
  twitterFollowStatus,
  twitterUserCache,
  userSettings,
  users,
} from "../../../drizzle/schema/index.js";
import { isCategoryId, parseCategories, type CategoryId } from "../core/category.js";
import {
  CREATOR_SEARCH_LIMIT,
  CREATOR_SEARCH_PROFILE_FALLBACK_LIMIT,
  escapeLikePattern,
  normalizeCreatorSearchQuery,
  textMatchesQuery,
} from "../core/creator-search.js";
import { isLocationVisibleToOthers } from "../core/location-visibility.js";
import { classifyLocationToPrefectureName } from "../core/prefecture-classify.js";
import { LIVE_WINDOW_MS, type PrefectureCreatorListRow } from "../core/prefecture-creator-types.js";
import { isListedInPrefectureDirectory, parseTrailVisibility } from "../core/trail-visibility.js";
import { isValidShareSlug } from "../../../lib/twitter-username.js";
import {
  resolvePrefectureCreatorProfiles,
  toPrefectureCreatorListProfile,
} from "./prefecture-creator-profiles.js";
import { getOrCreateUserShareSlug } from "./queries.js";
import { getListedHandles } from "./listed-handle-cache.js";

type DB = PostgresJsDatabase<typeof schema>;

export type CreatorSearchRow = PrefectureCreatorListRow & {
  /** 最後に足あとを残した市区町村（無ければ都道府県） */
  lastPlace: string | null;
  /** 検索語が地名に当たったとき、その地名 */
  matchedPlace: string | null;
};

export type CreatorSearchParams = {
  query?: string | null;
  category?: string | null;
  viewerUserId?: number;
  /** 検索語も属性も無いときに見る範囲（ミリ秒）。既定は24時間 */
  recentWindowMs?: number;
  /** テスト用に現在時刻を差し込む */
  now?: number;
};

function toDate(value: unknown): Date | null {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** X の ID・表示名が検索語に当たる userId（twitter_user_cache / follow / users.name から引く） */
async function findUserIdsByProfile(db: DB, q: string): Promise<Set<number>> {
  const pattern = `%${escapeLikePattern(q)}%`;
  const ids = new Set<number>();

  const cacheRows = await db
    .select({ twitterId: twitterUserCache.twitterId, twitterUsername: twitterUserCache.twitterUsername })
    .from(twitterUserCache)
    .where(or(ilike(twitterUserCache.twitterUsername, pattern), ilike(twitterUserCache.displayName, pattern)))
    .limit(200);

  const openIds = cacheRows
    .map((r) => r.twitterId)
    .filter((id): id is string => !!id)
    .map((id) => `twitter:${id}`);
  const usernames = cacheRows.map((r) => r.twitterUsername);

  const userConds: SQL[] = [ilike(users.name, pattern)];
  if (openIds.length > 0) userConds.push(inArray(users.openId, openIds));
  const userRows = await db
    .select({ id: users.id })
    .from(users)
    .where(or(...userConds))
    .limit(500);
  for (const r of userRows) ids.add(r.id);

  const followConds: SQL[] = [ilike(twitterFollowStatus.twitterUsername, pattern)];
  if (usernames.length > 0) followConds.push(inArray(twitterFollowStatus.twitterUsername, usernames));
  const followRows = await db
    .select({ userId: twitterFollowStatus.userId })
    .from(twitterFollowStatus)
    .where(or(...followConds))
    .limit(500);
  for (const r of followRows) ids.add(r.userId);

  return ids;
}

export async function searchPublicCreators(
  db: DB,
  params: CreatorSearchParams,
): Promise<CreatorSearchRow[]> {
  const q = normalizeCreatorSearchQuery(params.query);
  const category: CategoryId | null = isCategoryId(params.category) ? params.category : null;
  const now = params.now ?? Date.now();
  const viewerUserId = params.viewerUserId;

  const blockedIds = new Set<number>();
  if (viewerUserId != null) {
    const blockRows = await db
      .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
      .from(blocks)
      .where(or(eq(blocks.blockerId, viewerUserId), eq(blocks.blockedId, viewerUserId)));
    for (const r of blockRows) {
      blockedIds.add(r.blockerId === viewerUserId ? r.blockedId : r.blockerId);
    }
  }

  const profileMatchedIds = q ? await findUserIdsByProfile(db, q) : null;

  const locationConds: SQL[] = [eq(users.isSuspended, false), isNull(locations.deletedAt)];
  // 検索語も属性も無いときは「最近の足あと」だけを見る
  if (!q && !category) {
    locationConds.push(gte(locations.recordedAt, new Date(now - (params.recentWindowMs ?? 24 * 60 * 60 * 1000))));
  }
  if (category) {
    // categories はカンマ区切り。id は ASCII snake_case なので前後のカンマで完全一致させる
    locationConds.push(sql`(',' || ${users.categories} || ',') like ${`%,${category},%`}`);
  }

  const locationRows = await db
    .select({
      userId: locations.userId,
      prefecture: locations.prefecture,
      municipality: locations.municipality,
      lat: locations.lat,
      lng: locations.lng,
      latGrid: locations.latGrid,
      lngGrid: locations.lngGrid,
      recordedAt: locations.recordedAt,
      visibility: locations.visibility,
    })
    .from(locations)
    .innerJoin(users, eq(locations.userId, users.id))
    .where(and(...locationConds));

  type Agg = { lastStayedAt: Date; lastPlace: string | null; matchedPlace: string | null };
  const byUser = new Map<number, Agg>();

  for (const row of locationRows) {
    if (blockedIds.has(row.userId)) continue;
    if (!isLocationVisibleToOthers(row.visibility)) continue;
    const recordedAt = toDate(row.recordedAt);
    if (!recordedAt) continue;

    const prefecture = classifyLocationToPrefectureName(
      row.prefecture,
      row.municipality,
      row.lat ?? row.latGrid,
      row.lng ?? row.lngGrid,
    );
    const place = row.municipality || prefecture || null;

    let matchedPlace: string | null = null;
    if (q) {
      if (textMatchesQuery(row.municipality, q)) matchedPlace = row.municipality;
      else if (textMatchesQuery(prefecture, q)) matchedPlace = prefecture;
    }

    const prev = byUser.get(row.userId);
    if (!prev) {
      byUser.set(row.userId, { lastStayedAt: recordedAt, lastPlace: place, matchedPlace });
      continue;
    }
    if (recordedAt.getTime() > prev.lastStayedAt.getTime()) {
      prev.lastStayedAt = recordedAt;
      prev.lastPlace = place;
    }
    if (!prev.matchedPlace && matchedPlace) prev.matchedPlace = matchedPlace;
  }

  const allIds = [...byUser.keys()];
  if (allIds.length === 0) return [];

  const userRows = await db
    .select({
      id: users.id,
      name: users.name,
      openId: users.openId,
      isSuspended: users.isSuspended,
      shareSlug: users.shareSlug,
      categories: users.categories,
    })
    .from(users)
    .where(inArray(users.id, allIds));

  const settingsRows = await db
    .select({ userId: userSettings.userId, trailVisibility: userSettings.trailVisibility })
    .from(userSettings)
    .where(inArray(userSettings.userId, allIds));
  const visibilityByUserId = new Map(
    settingsRows.map((row) => [row.userId, parseTrailVisibility(row.trailVisibility)]),
  );

  // 一覧に出してよい人（都道府県一覧と同じ条件）を新しい順に
  const listable = userRows
    .filter((u) => !u.isSuspended)
    .filter((u) => isListedInPrefectureDirectory(visibilityByUserId.get(u.id) ?? "public"))
    .sort(
      (a, b) =>
        (byUser.get(b.id)?.lastStayedAt.getTime() ?? 0) -
        (byUser.get(a.id)?.lastStayedAt.getTime() ?? 0),
    );
  if (listable.length === 0) return [];

  // 検索語があるとき: DB だけで当たった人（表示名・地名・X キャッシュ）と、まだ当たっていない人に分ける。
  // ★Clerk で入った人（openId が clerk:…）は X の @ID が DB の users と結び付いていないため、
  //   DB だけでは @ID で当たらない（2026-12-26 「ruseak」で検索して 0 人、新潟県の一覧には出ていた）。
  //   当たっていない人は listed-handle-cache（30 分覚える・1回に新しく聞くのは上限まで・X API なし）の
  //   @ID・表示名で照らし合わせる。一度引いた人は人数の上限なく照らせる。
  const directHit = (id: number) => !q || profileMatchedIds?.has(id) || !!byUser.get(id)?.matchedPlace;
  const direct = listable.filter((u) => directHit(u.id));

  // 表示するプロフィールは今までどおり解決する（外部 API を叩きうるので先に人数を絞る）
  const directTop = direct.slice(0, CREATOR_SEARCH_LIMIT);
  const profileByUserId = await resolvePrefectureCreatorProfiles(db, directTop);
  // @ID が分からない人は出さない。先に外してから枠を数える（枠が欠けないように）
  const directListed = directTop.filter(
    (u) => !!toPrefectureCreatorListProfile(u, profileByUserId.get(u.id) ?? null).twitterHandle,
  );

  // 空いた枠を埋める: 先頭30人に入らなかった DB 一致の人と、DB で当たらなかった人。
  // どちらも listed-handle-cache の @ID で見て、DB で当たらなかった人は @ID・表示名が検索語に当たる人だけ。
  const fill: typeof listable = [];
  if (directListed.length < CREATOR_SEARCH_LIMIT) {
    const topIds = new Set(directTop.map((u) => u.id));
    const rest = listable.filter((u) => !topIds.has(u.id));
    const handles = await getListedHandles(db, rest, CREATOR_SEARCH_PROFILE_FALLBACK_LIMIT);
    for (const u of rest) {
      if (fill.length >= CREATOR_SEARCH_LIMIT - directListed.length) break;
      const h = handles.get(u.id);
      if (!h?.twitterHandle) continue;
      if (directHit(u.id) || (q && (textMatchesQuery(h.twitterHandle, q) || textMatchesQuery(h.displayName, q)))) {
        fill.push(u);
      }
    }
    // 枠に入れる人だけ、表示用に普通どおりプロフィールを引く（30人まで）
    if (fill.length > 0) {
      const more = await resolvePrefectureCreatorProfiles(db, fill);
      for (const [id, v] of more) profileByUserId.set(id, v);
    }
  }

  const listed = [...directListed, ...fill]
    .sort(
      (a, b) =>
        (byUser.get(b.id)?.lastStayedAt.getTime() ?? 0) -
        (byUser.get(a.id)?.lastStayedAt.getTime() ?? 0),
    )
    .slice(0, CREATOR_SEARCH_LIMIT);
  if (listed.length === 0) return [];

  for (const user of listed) {
    if (!isValidShareSlug(user.shareSlug)) {
      user.shareSlug = await getOrCreateUserShareSlug(db, user.id);
    }
  }

  const items: CreatorSearchRow[] = [];
  for (const user of listed) {
    const agg = byUser.get(user.id);
    if (!agg) continue;
    const profile = toPrefectureCreatorListProfile(user, profileByUserId.get(user.id) ?? null);
    // 人をさがすは X の @ID が分かる人だけ（12-24: 同じ本人の Google ログインの別アカウントが別の人として出た）
    if (!profile.twitterHandle) continue;
    items.push({
      userId: user.id,
      displayName: profile.displayName,
      twitterHandle: profile.twitterHandle,
      profileImage: profile.profileImage,
      followersCount: profile.followersCount,
      kimitoProfileUrl: null,
      shareSlug: isValidShareSlug(user.shareSlug) ? user.shareSlug : null,
      lastStayedAt: agg.lastStayedAt,
      isLive: now - agg.lastStayedAt.getTime() < LIVE_WINDOW_MS,
      categories: parseCategories(user.categories),
      lastPlace: agg.lastPlace,
      matchedPlace: agg.matchedPlace,
    });
  }
  const { attachKimitoProfileUrls } = await import("./queries.js");
  await attachKimitoProfileUrls(items);
  return items;
}
