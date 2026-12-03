/**
 * server/db/funnel.ts — 課金ファネルの日次件数を書く口。
 *
 * どの関数も throw しない（計測の失敗で本来の処理を止めない）。
 * 個人IDは funnel_daily に書かない。userId は段階の判定に読むだけ。
 */
import { sql } from "drizzle-orm";
import type { getDb } from "./connection.js";
import { funnelDaily } from "../../drizzle/schema/index.js";
import {
  checkinFunnelSteps,
  funnelDayJst,
  type FunnelEntry,
  type FunnelStep,
} from "../../modules/encounter/core/funnel.js";

type DB = NonNullable<Awaited<ReturnType<typeof getDb>>>;

/** db.execute の戻りはドライバで形が違う（配列 / { rows }）。server/db-growth-alert.ts と同じ吸収。 */
function firstRow<T>(result: unknown): T | undefined {
  if (Array.isArray(result)) return (Array.isArray(result[0]) ? result[0][0] : result[0]) as T | undefined;
  const rows = (result as { rows?: T[] } | null)?.rows;
  return Array.isArray(rows) ? rows[0] : undefined;
}

/** 当日（日本時間）の (step, entry) 行を +1 する。 */
export async function recordFunnelEvent(
  db: DB,
  step: FunnelStep,
  entry: FunnelEntry = "none",
): Promise<void> {
  try {
    await db
      .insert(funnelDaily)
      .values({ day: funnelDayJst(), step, entry, count: 1 })
      .onConflictDoUpdate({
        target: [funnelDaily.day, funnelDaily.step, funnelDaily.entry],
        set: { count: sql`${funnelDaily.count} + 1` },
      });
  } catch (err) {
    console.warn("[funnel] record failed:", step, err);
  }
}

/**
 * チェックイン直後に first_checkin / activated_3in7 を数える。
 * ★recordedAt / createdAt は timezone なしの timestamp で、DB の既定（UTC）で書かれている前提。
 */
export async function recordCheckinFunnel(db: DB, userId: number): Promise<void> {
  try {
    const result = await db.execute(sql`
      SELECT
        count(l.id)::int AS "total",
        count(l.id) FILTER (
          WHERE ((l."recordedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo')::date
              = (now() AT TIME ZONE 'Asia/Tokyo')::date
        )::int AS "today",
        count(DISTINCT ((l."recordedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tokyo')::date) FILTER (
          WHERE l."recordedAt" < u."createdAt" + interval '7 days'
        )::int AS "days",
        bool_or(now() < (u."createdAt" AT TIME ZONE 'UTC') + interval '7 days') AS "within"
      FROM users u
      LEFT JOIN locations l ON l."userId" = u.id AND l.source = 'checkin'
      WHERE u.id = ${userId}
      GROUP BY u.id
    `);
    const row = firstRow<{ total: unknown; today: unknown; days: unknown; within: unknown }>(result);
    if (!row) return;
    const steps = checkinFunnelSteps({
      checkinsTotal: Number(row.total),
      checkinsToday: Number(row.today),
      activeDaysInFirstWeek: Number(row.days),
      withinFirstWeek: row.within === true,
    });
    for (const step of steps) await recordFunnelEvent(db, step);
  } catch (err) {
    console.warn("[funnel] checkin facts failed:", err);
  }
}
