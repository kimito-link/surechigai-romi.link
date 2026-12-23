/**
 * App Review 用デモアカウントの中身（足あと・すれ違い・みんなの居場所）。
 *
 * Apple の審査（Guideline 2.1(a)）は「ポスト・みんな・さがすに中身が出るアカウント」を求める。
 * デモアカウントにログインした直後に、次を1回だけ用意する（何度呼んでも増えない）:
 *   - 足あと（locations）と訪れた場所（visited_areas）… さがす・軌跡に出る
 *   - 見本ユーザー（既定は X の @yukkurikonta）とのすれ違い … ポストに出る
 * みんなの居場所は DB に書かず、presence.list がデモの閲覧者にだけ見本ユーザーを足して返す
 *   （buildReviewDemoShowcaseMarker）。
 *
 * ★実ユーザーへの影響を小さくするための決まり:
 *   - デモの足あとは private・source "manual"・過去日付。すれ違いマッチングに参加しない
 *     （manual はマッチング対象外、過去日付なのでタイムシフトの「直近アクティブ」にも入らない）
 *   - 見本ユーザーの足あとは「公開」かつ「自宅マスク外」のものだけ、500m グリッドに丸めて使う
 *   - すれ違いは見本ユーザー側を「開封済み」で入れる（未開封通知を鳴らさない）
 *   - ブロック関係・停止中なら見本ユーザーを使わない
 */
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  blocks,
  encounters,
  locations,
  twitterFollowStatus,
  twitterUserCache,
  userSettings,
  users,
  visitedAreas,
} from "../../../drizzle/schema/index.js";
import { H3_RES_5, H3_RES_7, toGrid, toH3Cell, toH3ParentCell, toH3R7 } from "../core/geo.js";
import { isHomeMasked } from "../core/privacy.js";
import { shortPlaceLabel } from "../core/live-presence.js";
import { normalizeTwitterUsername } from "../../../lib/twitter-username.js";
import { REVIEW_DEMO_LOGIN_METHOD } from "../../../shared/review-demo.js";
import type { LivePresenceMarker } from "./queries.js";

type DB = PostgresJsDatabase<typeof schema>;

export const DEFAULT_REVIEW_DEMO_SHOWCASE_X_USERNAME = "yukkurikonta";

/** 見本ユーザーの足あとが無いときだけ使う、デモ自身の足あと（駅前の 500m グリッド） */
export const REVIEW_DEMO_FALLBACK_PLACES: ReadonlyArray<DemoPlace> = [
  { lat: 35.698, lng: 139.773, municipality: "千代田区", prefecture: "東京都" },
  { lat: 35.658, lng: 139.701, municipality: "渋谷区", prefecture: "東京都" },
  { lat: 34.985, lng: 135.758, municipality: "京都市下京区", prefecture: "京都府" },
  { lat: 34.702, lng: 135.495, municipality: "大阪市北区", prefecture: "大阪府" },
];

/** 足あと・すれ違いを何日前の日付で置くか（日付を分けて UNIQUE(pair, day) にぶつけない） */
const DAYS_AGO = [3, 5, 8, 12, 16, 20] as const;
const MAX_PLACES = DAYS_AGO.length;

export type DemoPlace = {
  lat: number;
  lng: number;
  municipality: string | null;
  prefecture: string | null;
};

export type ShowcaseLocationRow = {
  h3R8: string;
  latGrid: number;
  lngGrid: number;
  municipality: string | null;
  prefecture: string | null;
};

// ---------------------------------------------------------------------------
// 純粋関数（テスト対象）
// ---------------------------------------------------------------------------

/**
 * 見本ユーザーの公開足あと（新しい順）から、デモに使う場所を選ぶ。
 * 自宅マスクのセルは除き、同じ h3 res7 は1つにまとめる。
 */
export function pickShowcasePlaces(
  rows: ReadonlyArray<ShowcaseLocationRow>,
  homeMaskCell: string | null,
  max = MAX_PLACES,
): DemoPlace[] {
  const seen = new Set<string>();
  const out: DemoPlace[] = [];
  for (const row of rows) {
    if (isHomeMasked(row.h3R8, homeMaskCell)) continue;
    const key = toH3ParentCell(row.h3R8, H3_RES_7);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      lat: row.latGrid,
      lng: row.lngGrid,
      municipality: row.municipality,
      prefecture: row.prefecture,
    });
    if (out.length >= max) break;
  }
  return out;
}

export function daysAgo(days: number, now = Date.now()): Date {
  // 正午に揃える（dayKey が日付の境目でぶれないように）
  const d = new Date(now - days * 24 * 60 * 60 * 1000);
  d.setUTCHours(3, 0, 0, 0); // JST 12:00
  return d;
}

/** encounters は userAId < userBId で持つ。見本ユーザー側を開封済みにする */
export function buildDemoEncounterRow(
  demoUserId: number,
  showcaseUserId: number,
  place: DemoPlace,
  occurredAt: Date,
): typeof encounters.$inferInsert {
  const userAId = Math.min(demoUserId, showcaseUserId);
  const userBId = Math.max(demoUserId, showcaseUserId);
  const showcaseIsA = showcaseUserId === userAId;
  const { latGrid, lngGrid } = toGrid(place.lat, place.lng);
  return {
    userAId,
    userBId,
    tier: 1,
    h3R7: toH3R7(latGrid, lngGrid),
    areaName: place.municipality,
    prefecture: place.prefecture,
    occurredAt,
    dayKey: occurredAt.toISOString().slice(0, 10),
    openedByA: showcaseIsA ? occurredAt : null,
    openedByB: showcaseIsA ? null : occurredAt,
  };
}

// ---------------------------------------------------------------------------
// 見本ユーザーを探す
// ---------------------------------------------------------------------------

async function isBlockedPair(db: DB, a: number, b: number): Promise<boolean> {
  const rows = await db
    .select({ id: blocks.id })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * 見本ユーザーの users.id を探す。見つからなければ null（そのときは見本なしで用意する）。
 *   1. REVIEW_DEMO_SHOWCASE_USER_ID（数値）
 *   2. X のユーザー名（REVIEW_DEMO_SHOWCASE_X_USERNAME、既定 yukkurikonta）から
 *      旧 X ログイン（openId twitter:<id>）/ フォロー状態の記録 / 表示名の一致 で候補を集め、
 *      公開足あとが一番新しい人を選ぶ
 */
export async function resolveReviewDemoShowcaseUserId(
  db: DB,
  demoUserId: number,
  env: NodeJS.ProcessEnv = process.env,
): Promise<number | null> {
  const candidates = new Set<number>();

  const fixedId = Number.parseInt(env.REVIEW_DEMO_SHOWCASE_USER_ID?.trim() ?? "", 10);
  if (Number.isInteger(fixedId) && fixedId > 0) candidates.add(fixedId);

  if (candidates.size === 0) {
    const username = normalizeTwitterUsername(
      env.REVIEW_DEMO_SHOWCASE_X_USERNAME?.trim() || DEFAULT_REVIEW_DEMO_SHOWCASE_X_USERNAME,
    );
    if (!username) return null;
    const lower = username.toLowerCase();

    const cacheRows = await db
      .select({ twitterId: twitterUserCache.twitterId, displayName: twitterUserCache.displayName })
      .from(twitterUserCache)
      .where(sql`lower(${twitterUserCache.twitterUsername}) = ${lower}`)
      .limit(1);
    const cache = cacheRows[0];

    if (cache?.twitterId) {
      const legacy = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.openId, `twitter:${cache.twitterId}`))
        .limit(1);
      for (const r of legacy) candidates.add(r.id);
    }

    const follow = await db
      .selectDistinct({ userId: twitterFollowStatus.userId })
      .from(twitterFollowStatus)
      .where(sql`lower(${twitterFollowStatus.twitterUsername}) = ${lower}`)
      .limit(5);
    for (const r of follow) candidates.add(r.userId);

    if (cache?.displayName) {
      const byName = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.name, cache.displayName))
        .limit(5);
      for (const r of byName) candidates.add(r.id);
    }
  }

  candidates.delete(demoUserId);
  if (candidates.size === 0) return null;

  const rows = await db
    .select({
      id: users.id,
      isSuspended: users.isSuspended,
      loginMethod: users.loginMethod,
      latest: sql<string | null>`(
        select max(${locations.recordedAt}) from ${locations}
        where ${locations.userId} = ${users.id}
          and ${locations.deletedAt} is null
          and ${locations.visibility} = 'public'
      )`,
    })
    .from(users)
    .where(inArray(users.id, [...candidates]));

  const usable = rows
    .filter((r) => !r.isSuspended && r.loginMethod !== REVIEW_DEMO_LOGIN_METHOD)
    .sort((a, b) => {
      const ta = a.latest ? new Date(a.latest).getTime() : 0;
      const tb = b.latest ? new Date(b.latest).getTime() : 0;
      return tb - ta;
    });

  for (const r of usable) {
    if (!(await isBlockedPair(db, demoUserId, r.id))) return r.id;
  }
  return null;
}

async function loadShowcasePlaces(db: DB, showcaseUserId: number): Promise<DemoPlace[]> {
  const [settings] = await db
    .select({ homeMaskCell: userSettings.homeMaskCell })
    .from(userSettings)
    .where(eq(userSettings.userId, showcaseUserId))
    .limit(1);
  const rows = await db
    .select({
      h3R8: locations.h3R8,
      latGrid: locations.latGrid,
      lngGrid: locations.lngGrid,
      municipality: locations.municipality,
      prefecture: locations.prefecture,
    })
    .from(locations)
    .where(
      and(
        eq(locations.userId, showcaseUserId),
        isNull(locations.deletedAt),
        eq(locations.visibility, "public"),
      ),
    )
    .orderBy(desc(locations.recordedAt))
    .limit(60);
  return pickShowcasePlaces(rows, settings?.homeMaskCell ?? null);
}

// ---------------------------------------------------------------------------
// 用意する（何度呼んでも同じ）
// ---------------------------------------------------------------------------

export async function ensureReviewDemoContent(
  db: DB,
  demoUserId: number,
): Promise<{ showcaseUserId: number | null; insertedLocations: number; insertedEncounters: number }> {
  const showcaseUserId = await resolveReviewDemoShowcaseUserId(db, demoUserId);
  const showcasePlaces = showcaseUserId ? await loadShowcasePlaces(db, showcaseUserId) : [];
  const places = showcasePlaces.length > 0 ? showcasePlaces : [...REVIEW_DEMO_FALLBACK_PLACES];

  // 軌跡は「自分だけ」。デモの足あとを他の人の画面に出さない
  await db
    .insert(userSettings)
    .values({ userId: demoUserId, trailVisibility: "private" })
    .onConflictDoNothing();

  let insertedLocations = 0;
  const [hasLocation] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.userId, demoUserId), isNull(locations.deletedAt)))
    .limit(1);

  if (!hasLocation) {
    const now = Date.now();
    const locationRows = places.slice(0, MAX_PLACES).map((place, i) => {
      const { latGrid, lngGrid } = toGrid(place.lat, place.lng);
      const h3R8 = toH3Cell(latGrid, lngGrid, 8);
      return {
        userId: demoUserId,
        h3R8,
        h3R7: toH3ParentCell(h3R8, H3_RES_7),
        h3R5: toH3ParentCell(h3R8, H3_RES_5),
        latGrid,
        lngGrid,
        lat: latGrid,
        lng: lngGrid,
        accuracyM: null,
        municipality: place.municipality,
        prefecture: place.prefecture,
        address: null,
        recordedAt: daysAgo(DAYS_AGO[i] ?? 20, now),
        visibility: "private",
        // ★manual はすれ違いマッチングの対象外（実ユーザーにデモが現れない）
        source: "manual",
      };
    });
    if (locationRows.length > 0) {
      await db.insert(locations).values(locationRows);
      insertedLocations = locationRows.length;
    }

    // さがす（図鑑）の「訪れた場所」。lastVisitedAt も過去にしてタイムシフト候補に入れない
    const areaRows = locationRows.map((row) => ({
      userId: demoUserId,
      h3R7: toH3R7(row.latGrid, row.lngGrid),
      municipality: row.municipality,
      prefecture: row.prefecture,
      firstVisitedAt: row.recordedAt,
      lastVisitedAt: row.recordedAt,
      visitCount: 1,
    }));
    if (areaRows.length > 0) {
      await db.insert(visitedAreas).values(areaRows).onConflictDoNothing();
    }
  }

  let insertedEncounters = 0;
  if (showcaseUserId) {
    const userAId = Math.min(demoUserId, showcaseUserId);
    const userBId = Math.max(demoUserId, showcaseUserId);
    const [hasEncounter] = await db
      .select({ id: encounters.id })
      .from(encounters)
      .where(and(eq(encounters.userAId, userAId), eq(encounters.userBId, userBId)))
      .limit(1);
    if (!hasEncounter) {
      const now = Date.now();
      const rows = places
        .slice(0, 3)
        .map((place, i) =>
          buildDemoEncounterRow(demoUserId, showcaseUserId, place, daysAgo(DAYS_AGO[i] ?? 20, now)),
        );
      await db.insert(encounters).values(rows).onConflictDoNothing();
      insertedEncounters = rows.length;
    }
  }

  return { showcaseUserId, insertedLocations, insertedEncounters };
}

// ---------------------------------------------------------------------------
// みんなの居場所（デモの閲覧者にだけ見本ユーザーを足す）
// ---------------------------------------------------------------------------

export type ReviewDemoShowcaseMarker = LivePresenceMarker & { showcase: true };

export async function buildReviewDemoShowcaseMarker(
  db: DB,
  demoUserId: number,
  existingUserIds: ReadonlySet<number>,
): Promise<ReviewDemoShowcaseMarker | null> {
  const showcaseUserId = await resolveReviewDemoShowcaseUserId(db, demoUserId);
  if (!showcaseUserId || existingUserIds.has(showcaseUserId)) return null;

  const [row] = await db
    .select({
      name: users.name,
      shareSlug: users.shareSlug,
      locationPausedUntil: userSettings.locationPausedUntil,
    })
    .from(users)
    .leftJoin(userSettings, eq(userSettings.userId, users.id))
    .where(and(eq(users.id, showcaseUserId), eq(users.isSuspended, false)))
    .limit(1);
  if (!row) return null;
  if (row.locationPausedUntil && row.locationPausedUntil.getTime() > Date.now()) return null;

  const [place] = await loadShowcasePlaces(db, showcaseUserId);
  if (!place) return null;

  const { resolvePresenceTwitter } = await import("./queries.js");
  const { profileImage, username, followersCount } = await resolvePresenceTwitter(
    db,
    showcaseUserId,
    row.name,
  );

  const { lookupKimitoPublicPages } = await import("../../../server/kimito-public-page.js");
  const pages = await lookupKimitoPublicPages([username]);

  return {
    userId: showcaseUserId,
    // 見本には【デモ】を付ける（2026-12-23 りんくさん。本物の人と見分けられるように）
    name: `【デモ】${row.name ?? "見本"}`,
    profileImage,
    username,
    followersCount,
    shareSlug: row.shareSlug && /^[A-Za-z0-9]{1,16}$/.test(row.shareSlug) ? row.shareSlug : null,
    kimitoProfileUrl: username ? pages.get(username.toLowerCase()) ?? null : null,
    lat: place.lat,
    lng: place.lng,
    place: shortPlaceLabel(place.municipality, place.prefecture),
    updatedAt: new Date().toISOString(),
    isSelf: false,
    showcase: true,
  };
}
