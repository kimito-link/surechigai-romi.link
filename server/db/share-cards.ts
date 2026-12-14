/**
 * 凍結共有カードの読み書き。公開レスポンスへ番地や生座標は載せない。
 */
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../drizzle/schema/index.js";
import { shareCards, type InsertShareCard } from "../../drizzle/schema/share-cards.js";
import { users } from "../../drizzle/schema/users.js";
import { locations, userSettings } from "../../drizzle/schema/index.js";
import { isLocationVisibleToOthers } from "../../modules/encounter/core/location-visibility.js";

type DB = PostgresJsDatabase<typeof schema>;

export async function insertShareCard(db: DB, row: InsertShareCard): Promise<void> {
  await db.insert(shareCards).values(row);
}

export async function getShareCardById(db: DB, id: string) {
  const rows = await db.select().from(shareCards).where(eq(shareCards.id, id)).limit(1);
  return rows[0] ?? null;
}

/**
 * カードを共有した人の公開スラッグ（/u/<slug>）。停止中・スラッグ未発行なら null。
 * 人がカードを押したときの着地先に使う（api/s/[id].ts の ?go=1）。
 */
export async function getShareCardOwnerSlug(db: DB, id: string): Promise<string | null> {
  const rows = await db
    .select({ shareSlug: users.shareSlug, isSuspended: users.isSuspended })
    .from(shareCards)
    .innerJoin(users, eq(users.id, shareCards.userId))
    .where(eq(shareCards.id, id))
    .limit(1);
  const row = rows[0];
  if (!row || row.isSuspended) return null;
  return row.shareSlug ?? null;
}

/** 凍結し直すときに描く足あと。カードを作った時点の、他の人に見せてよい最新の地点。 */
export type ShareCardFootprint = {
  area: string | null;
  prefecture: string | null;
  address: string | null;
  lat: number;
  lng: number;
  recordedAt: Date;
};

/**
 * カードを作った時点（createdAt）で最新だった公開の足あと。ogp.createShareCard が
 * そのとき選んだ地点（getShareInfoBySlug の ogpContext: 最新の公開地点・正確な座標）と同じ選び方。
 * 停止中・位置の公開を一時停止中・地点が無い・カードの地名と合わないときは null（凍結し直さない）。
 */
export async function getShareCardFootprint(
  db: DB,
  card: { userId: number; areaText: string | null; createdAt: Date },
): Promise<ShareCardFootprint | null> {
  const userRows = await db
    .select({ isSuspended: users.isSuspended })
    .from(users)
    .where(eq(users.id, card.userId))
    .limit(1);
  if (!userRows[0] || userRows[0].isSuspended) return null;
  const settingsRows = await db
    .select({ locationPausedUntil: userSettings.locationPausedUntil })
    .from(userSettings)
    .where(eq(userSettings.userId, card.userId))
    .limit(1);
  const pausedUntil = settingsRows[0]?.locationPausedUntil;
  if (pausedUntil && pausedUntil.getTime() > Date.now()) return null;

  const rows = await db
    .select({
      lat: locations.lat,
      lng: locations.lng,
      municipality: locations.municipality,
      prefecture: locations.prefecture,
      address: locations.address,
      recordedAt: locations.recordedAt,
      visibility: locations.visibility,
    })
    .from(locations)
    .where(
      and(
        eq(locations.userId, card.userId),
        isNull(locations.deletedAt),
        lte(locations.recordedAt, card.createdAt),
      ),
    )
    .orderBy(desc(locations.recordedAt))
    .limit(20);
  const loc = rows.find((r) => isLocationVisibleToOthers(r.visibility));
  if (!loc || loc.lat == null || loc.lng == null) return null;
  if (!footprintMatchesCard(card.areaText, loc.municipality)) return null;
  return {
    area: loc.municipality,
    prefecture: loc.prefecture,
    address: loc.address,
    lat: loc.lat,
    lng: loc.lng,
    recordedAt: loc.recordedAt,
  };
}

/** カードに書いた地名と足あとの市区町村が合うか。合わない地点で描き直すと、ポストと違う場所になる。 */
export function footprintMatchesCard(
  areaText: string | null | undefined,
  municipality: string | null | undefined,
): boolean {
  const text = areaText?.trim();
  const city = municipality?.trim();
  if (!text || !city) return false;
  return text.includes(city);
}

/** 凍結し直した画像に差し替える（lib/ogp/heal-share-card.ts）。 */
export async function updateShareCardImageUrl(db: DB, id: string, imageUrl: string): Promise<void> {
  await db.update(shareCards).set({ imageUrl }).where(eq(shareCards.id, id));
}
