/**
 * 年間ふり返りの DB 読み出し。集計そのものは core/year-review.ts（純関数）。
 *
 * 読むのは本人の足あとの「時刻・都道府県・市区町村」だけ。座標は使わない。
 * 削除した足あと（deletedAt あり）は数えない。
 */
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  buildYearReview,
  jstYearRange,
  municipalityKey,
  type YearReview,
} from "../core/year-review.js";

type DB = PostgresJsDatabase<typeof schema>;
const { locations } = schema;

/** 1年分の上限。毎日数十回記録しても届かない量。超えた分は数えない（DB を守る） */
const MAX_ROWS_PER_YEAR = 20000;

export async function getYearReview(db: DB, userId: number, year: number): Promise<YearReview> {
  const { start, end } = jstYearRange(year);

  const rows = await db
    .select({
      recordedAt: locations.recordedAt,
      prefecture: locations.prefecture,
      municipality: locations.municipality,
    })
    .from(locations)
    .where(
      and(
        eq(locations.userId, userId),
        isNull(locations.deletedAt),
        gte(locations.recordedAt, start),
        lt(locations.recordedAt, end),
      ),
    )
    .limit(MAX_ROWS_PER_YEAR);

  // その年より前に行ったことのある市区町村（「初めて行った」の判定用）
  const prior = await db
    .selectDistinct({
      prefecture: locations.prefecture,
      municipality: locations.municipality,
    })
    .from(locations)
    .where(
      and(
        eq(locations.userId, userId),
        isNull(locations.deletedAt),
        lt(locations.recordedAt, start),
        sql`${locations.municipality} IS NOT NULL`,
      ),
    );

  const priorKeys = new Set<string>();
  for (const p of prior) {
    if (p.prefecture && p.municipality) priorKeys.add(municipalityKey(p.prefecture.trim(), p.municipality.trim()));
  }

  return buildYearReview(year, rows, priorKeys);
}
