/**
 * 生データ書き出しの DB 読み出し（core/data-export.ts）。
 * 足あとは id の昇順でページング（cursor = 前ページの最後の id）。消した足あとは含めない。
 */
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  DATA_EXPORT_PAGE_SIZE,
  toExportedLocation,
  toExportedVisitedArea,
  type ExportedLocation,
  type ExportedVisitedArea,
} from "../core/data-export.js";

type DB = PostgresJsDatabase<typeof schema>;
const { locations, visitedAreas } = schema;

export async function getMyDataExportPage(
  db: DB,
  userId: number,
  cursor: number,
): Promise<{ locations: ExportedLocation[]; visitedAreas: ExportedVisitedArea[] | null; nextCursor: number | null }> {
  const rows = await db
    .select({
      id: locations.id,
      lat: locations.lat,
      lng: locations.lng,
      accuracyM: locations.accuracyM,
      prefecture: locations.prefecture,
      municipality: locations.municipality,
      address: locations.address,
      placeName: locations.placeName,
      note: locations.note,
      visibility: locations.visibility,
      source: locations.source,
      recordedAt: locations.recordedAt,
    })
    .from(locations)
    .where(and(eq(locations.userId, userId), isNull(locations.deletedAt), gt(locations.id, cursor)))
    .orderBy(asc(locations.id))
    .limit(DATA_EXPORT_PAGE_SIZE + 1);

  const hasMore = rows.length > DATA_EXPORT_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, DATA_EXPORT_PAGE_SIZE) : rows;

  // 訪問エリアは最初のページでだけ返す（件数は市区町村の数なので小さい）
  let areas: ExportedVisitedArea[] | null = null;
  if (cursor === 0) {
    const areaRows = await db
      .select({
        prefecture: visitedAreas.prefecture,
        municipality: visitedAreas.municipality,
        firstVisitedAt: visitedAreas.firstVisitedAt,
        lastVisitedAt: visitedAreas.lastVisitedAt,
        visitCount: visitedAreas.visitCount,
      })
      .from(visitedAreas)
      .where(eq(visitedAreas.userId, userId))
      .orderBy(asc(visitedAreas.firstVisitedAt));
    areas = areaRows.map(toExportedVisitedArea);
  }

  return {
    locations: page.map((r) => toExportedLocation(r as Parameters<typeof toExportedLocation>[0])),
    visitedAreas: areas,
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}
