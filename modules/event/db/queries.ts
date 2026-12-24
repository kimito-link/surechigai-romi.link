/**
 * modules/event/db/queries.ts
 *
 * events テーブルへの Drizzle クエリ層。tRPC ルーターから呼ばれる。
 * DBクライアントを引数で受け取る（encounter モジュールと同じ規約）。
 */

import { and, eq, gte, gt, lte, desc, asc, sql, isNull, isNotNull, or, inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import { events } from "../../../drizzle/schema/index.js";
import type { InsertEvent, Event } from "../../../drizzle/schema/event.js";

type DB = PostgresJsDatabase<typeof schema>;

/** イベント作成。INSERT した行を返す。 */
export async function insertEvent(db: DB, values: InsertEvent): Promise<Event> {
  const rows = await db.insert(events).values(values).returning();
  return rows[0];
}

/** id でイベント1件取得（オーナー検証・詳細表示用）。 */
export async function getEventById(db: DB, id: number): Promise<Event | null> {
  const rows = await db.select().from(events).where(eq(events.id, id)).limit(1);
  return rows[0] ?? null;
}

/**
 * 公開イベントのうち、これからの予定（startAt が now 以降、canceled/ended 以外）を取得。
 * カレンダー表示用。unlisted は含めない。
 */
export async function listUpcomingPublic(
  db: DB,
  now: Date,
  limit = 50
): Promise<Event[]> {
  return db
    .select()
    .from(events)
    .where(
      and(
        eq(events.visibility, "public"),
        gte(events.startAt, now),
        sql`${events.status} NOT IN ('canceled','ended')`
      )
    )
    .orderBy(asc(events.startAt))
    .limit(limit);
}

/**
 * 「今ライブ中」の公開イベントを取得。在席マップ用。
 * (endAt 未設定 or 未来) かつ、次のどちらか:
 *   - status が live で liveCheckinAt 設定済み（主催が手でライブにした）
 *   - status が upcoming で startAt を過ぎ、終了時刻（endAt）が登録されている（登録した開始時刻で自動的にライブ扱い。2026-12-23）
 *     ★終了時刻の無い upcoming は自動でライブにしない。終わりが無いと古い試験の集まりが永久に「ライブ中」に出る（2026-12-24 本番で発生）。
 * ★手でライブにし忘れても、開始時刻から終了時刻まで自動で出て、終われば自動で消える。
 *   判定は modules/event/core/event-day.ts の isEventLiveAt と同じ（揃えて直すこと）。
 * prefecture 指定時はその県に絞る。
 */
export async function listLivePublic(
  db: DB,
  now: Date,
  prefecture?: string,
  limit = 100
): Promise<Event[]> {
  const conds = [
    eq(events.visibility, "public"),
    or(isNull(events.endAt), gt(events.endAt, now)),
    or(
      and(eq(events.status, "live"), sql`${events.liveCheckinAt} IS NOT NULL`),
      and(eq(events.status, "upcoming"), lte(events.startAt, now), isNotNull(events.endAt)),
    ),
  ];
  if (prefecture) conds.push(eq(events.prefecture, prefecture));

  return db
    .select()
    .from(events)
    .where(and(...conds))
    .orderBy(desc(sql`coalesce(${events.liveCheckinAt}, ${events.startAt})`))
    .limit(limit);
}

/**
 * 県ごとの「これから/ライブ中」公開イベント件数。在席マップのグリッド（「千葉 5件」）用。
 */
export async function countByPrefecture(
  db: DB,
  now: Date
): Promise<{ prefecture: string; count: number }[]> {
  const rows = await db
    .select({
      prefecture: events.prefecture,
      count: sql<number>`count(*)`,
    })
    .from(events)
    .where(
      and(
        eq(events.visibility, "public"),
        eq(events.locationType, "offline"),
        sql`${events.prefecture} IS NOT NULL`,
        inArray(events.status, ["upcoming", "live"]),
        or(isNull(events.endAt), gt(events.endAt, now))
      )
    )
    .groupBy(events.prefecture);

  return rows
    .filter((r): r is { prefecture: string; count: number } => r.prefecture != null)
    .map((r) => ({ prefecture: r.prefecture, count: Number(r.count) }));
}

/** 自分が主催するイベント一覧。 */
export async function listMyEvents(db: DB, creatorId: number): Promise<Event[]> {
  return db
    .select()
    .from(events)
    .where(eq(events.creatorId, creatorId))
    .orderBy(desc(events.startAt));
}

/** status / liveCheckinAt を更新（ライブ表明・終了・キャンセル）。オーナーのみ。 */
export async function updateEventStatus(
  db: DB,
  params: {
    id: number;
    creatorId: number;
    status: "upcoming" | "live" | "ended" | "canceled";
    liveCheckinAt?: Date | null;
  }
): Promise<boolean> {
  const set: Partial<InsertEvent> = {
    status: params.status,
    updatedAt: new Date(),
  };
  if (params.liveCheckinAt !== undefined) set.liveCheckinAt = params.liveCheckinAt;

  const rows = await db
    .update(events)
    .set(set)
    .where(and(eq(events.id, params.id), eq(events.creatorId, params.creatorId)))
    .returning({ id: events.id });
  return rows.length > 0;
}
