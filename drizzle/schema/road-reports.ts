/**
 * road_reports — 道の状況（渋滞・通行止め・凍結・立ち往生・流れてる）の報告（2026-12-20）。
 *
 * チェックインした足あと（locations）1件に1つ。押し直したら種類を上書きする。
 * 座標は足あとと同じ正確な値（「それどこ？」に答えるため。CLAUDE.md 設計原則1）。
 * 地図に出すのは直近3時間だけだが、行は消さない（退会時に所有者分を消す）。
 */
import { index, integer, pgTable, real, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const roadReports = pgTable(
  "road_reports",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    /** 元の足あと（locations.id）。1足あと1報告 */
    locationId: integer("locationId").notNull(),
    /** modules/encounter/core/road-report.ts の ROAD_REPORT_KINDS */
    kind: varchar("kind", { length: 16 }).notNull(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    /** 地図のピンに出す地名（足あとの場所名 or 市区町村） */
    place: text("place"),
    reportedAt: timestamp("reportedAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("road_reports_locationId_unique").on(table.locationId),
    index("road_reports_reportedAt_idx").on(table.reportedAt),
    index("road_reports_userId_idx").on(table.userId),
  ],
);

export type RoadReport = typeof roadReports.$inferSelect;
export type InsertRoadReport = typeof roadReports.$inferInsert;
