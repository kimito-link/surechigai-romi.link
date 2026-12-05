/**
 * 凍結共有カードの読み書き。公開レスポンスへ番地や生座標は載せない。
 */
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../drizzle/schema/index.js";
import { shareCards, type InsertShareCard } from "../../drizzle/schema/share-cards.js";
import { users } from "../../drizzle/schema/users.js";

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
