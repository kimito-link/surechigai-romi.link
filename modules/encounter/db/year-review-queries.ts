/**
 * 年間ふり返りの DB 読み出し。集計そのものは core/year-review.ts（純関数）。
 *
 * 読むのは本人の足あとの「時刻・都道府県・市区町村」だけ。座標は使わない。
 * 削除した足あと（deletedAt あり）は数えない。
 */
import { and, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  buildYearReview,
  jstYearRange,
  municipalityKey,
  type YearReview,
} from "../core/year-review.js";

import { buildPublicYearSummary, type PublicYearSummary } from "../core/public-year-summary.js";
import { shouldMaskHomeCellFromShare } from "../core/location-visibility.js";
import { canViewerAccessOwnerTrail } from "./queries.js";

type DB = PostgresJsDatabase<typeof schema>;
const { locations, users, userSettings } = schema;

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

/**
 * 公開ページ /u/<slug> の「〇〇年の足あと」まとめ。
 *
 * 見せてよいかは ogp.getTrailBySlug（getPublicTrailByShareSlug）と同じ規則で決める:
 * slug の持ち主が停止されていない・軌跡の公開範囲（trailVisibility）で見てよい・
 * 記録を一時停止していない・削除していない・座標がある・自宅マスクのセルは他人に出さない・
 * 足あとごとの非公開は本人以外に数えない。見せられないときは null。
 * 地図に出すのは最新120件だが、このまとめはその年の公開済みの足あと全部を数える。
 */
export async function getPublicYearSummaryBySlug(
  db: DB,
  slug: string,
  year: number,
  viewerUserId: number | null,
): Promise<PublicYearSummary | null> {
  const userRows = await db
    .select({ id: users.id, isSuspended: users.isSuspended })
    .from(users)
    .where(eq(users.shareSlug, slug))
    .limit(1);
  const owner = userRows[0];
  if (!owner || owner.isSuspended) return null;

  const settingsRows = await db.select().from(userSettings).where(eq(userSettings.userId, owner.id)).limit(1);
  const settings = settingsRows[0];
  const allowed = await canViewerAccessOwnerTrail(db, owner.id, viewerUserId, settings?.trailVisibility);
  if (!allowed) return null;
  const paused = settings?.locationPausedUntil ? settings.locationPausedUntil.getTime() > Date.now() : false;
  if (paused) return null;

  const homeMaskCell = settings?.homeMaskCell ?? null;
  const maskHome = shouldMaskHomeCellFromShare(homeMaskCell, viewerUserId, owner.id);
  const { start, end } = jstYearRange(year);
  const conditions = [
    eq(locations.userId, owner.id),
    isNull(locations.deletedAt),
    gte(locations.recordedAt, start),
    lt(locations.recordedAt, end),
    sql`${locations.lat} IS NOT NULL`,
    sql`${locations.lng} IS NOT NULL`,
  ];
  if (maskHome && homeMaskCell) conditions.push(ne(locations.h3R8, homeMaskCell));

  const rows = await db
    .select({
      recordedAt: locations.recordedAt,
      prefecture: locations.prefecture,
      municipality: locations.municipality,
      visibility: locations.visibility,
    })
    .from(locations)
    .where(and(...conditions))
    .limit(MAX_ROWS_PER_YEAR);

  return buildPublicYearSummary(year, rows, { isOwner: viewerUserId === owner.id });
}
