/**
 * modules/encounter/api/road-report.ts
 *
 * 道の状況（雪道の渋滞・通行止めなど）の tRPC ルーター（2026-12-20 りんくさん）。
 * - roadReport.create: チェックインしたばかりの足あとに、道の状況を1つ付ける（押し直しで上書き）
 * - roadReport.recent: 地図の中心から50km以内・直近3時間の報告。
 *   ★公開（2026-12-22）: ログインしていない人も /road で「いまの道」を見られる。投稿（create）はログイン必須のまま。
 *   返すのは種類・正確な座標・地名・時刻だけで、報告した人は返さない（ゲストにも同じ形）。
 *
 * ★座標は足あと（locations）の正確な値をサーバー側で写す。クライアントから座標は受け取らない
 *   （他人の場所や架空の場所に「渋滞」を置けないようにする）。
 * ★表 road_reports が本番にまだ無い間も、チェックインやシェアは止めない:
 *   create は {ok:false}、recent は空配列を返す。
 */
import { z } from "zod";
import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { router, protectedProcedure, publicProcedure } from "../../../server/_core/trpc.js";
import { getDb } from "../../../server/db/connection.js";
import { locations, roadReports, users } from "../../../drizzle/schema/index.js";
import { getBlockedUserIds } from "../db/queries.js";
import {
  ROAD_REPORT_KINDS,
  ROAD_REPORT_LIMIT,
  ROAD_REPORT_MAX_LOCATION_AGE_MS,
  ROAD_REPORT_RADIUS_KM,
  ROAD_REPORT_WINDOW_MS,
  boundingBox,
  pickRoadReportMarkers,
  type RoadReportMarker,
} from "../core/road-report.js";

export type RoadReportCreateResult =
  | { ok: true; id: number }
  | { ok: false; reason: "not_found" | "too_old" | "no_coords" | "unavailable" };

export const roadReportRouter = router({
  create: protectedProcedure
    .input(
      z.object({
        locationId: z.number().int().positive(),
        kind: z.enum(ROAD_REPORT_KINDS),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<RoadReportCreateResult> => {
      const db = await getDb();
      if (!db) return { ok: false, reason: "unavailable" };

      const rows = await db
        .select({
          id: locations.id,
          lat: locations.lat,
          lng: locations.lng,
          placeName: locations.placeName,
          municipality: locations.municipality,
          prefecture: locations.prefecture,
          recordedAt: locations.recordedAt,
        })
        .from(locations)
        .where(
          and(
            eq(locations.id, input.locationId),
            eq(locations.userId, ctx.user.id),
            isNull(locations.deletedAt),
          ),
        )
        .limit(1);
      const loc = rows[0];
      if (!loc) return { ok: false, reason: "not_found" };
      if (loc.lat == null || loc.lng == null) return { ok: false, reason: "no_coords" };
      if (Date.now() - new Date(loc.recordedAt).getTime() > ROAD_REPORT_MAX_LOCATION_AGE_MS) {
        return { ok: false, reason: "too_old" };
      }

      const place = loc.placeName || loc.municipality || loc.prefecture || null;
      try {
        const inserted = await db
          .insert(roadReports)
          .values({
            userId: ctx.user.id,
            locationId: loc.id,
            kind: input.kind,
            lat: loc.lat,
            lng: loc.lng,
            place,
          })
          .onConflictDoUpdate({
            target: roadReports.locationId,
            set: { kind: input.kind, reportedAt: new Date() },
          })
          .returning({ id: roadReports.id });
        const id = inserted[0]?.id;
        return id != null ? { ok: true, id } : { ok: false, reason: "unavailable" };
      } catch (err) {
        console.warn("[roadReport.create] failed:", err);
        return { ok: false, reason: "unavailable" };
      }
    }),

  recent: publicProcedure
    .input(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      }),
    )
    .query(async ({ ctx, input }): Promise<RoadReportMarker[]> => {
      const db = await getDb();
      if (!db) return [];
      const viewerId = ctx.user?.id ?? null;
      const center = { lat: input.lat, lng: input.lng };
      const box = boundingBox(center, ROAD_REPORT_RADIUS_KM);
      const since = new Date(Date.now() - ROAD_REPORT_WINDOW_MS);
      try {
        const [rows, blocked] = await Promise.all([
          db
            .select({
              id: roadReports.id,
              userId: roadReports.userId,
              kind: roadReports.kind,
              lat: roadReports.lat,
              lng: roadReports.lng,
              place: roadReports.place,
              reportedAt: roadReports.reportedAt,
            })
            .from(roadReports)
            .innerJoin(users, eq(users.id, roadReports.userId))
            .where(
              and(
                gte(roadReports.reportedAt, since),
                gte(roadReports.lat, box.minLat),
                lte(roadReports.lat, box.maxLat),
                gte(roadReports.lng, box.minLng),
                lte(roadReports.lng, box.maxLng),
                eq(users.isSuspended, false),
              ),
            )
            .orderBy(desc(roadReports.reportedAt))
            .limit(ROAD_REPORT_LIMIT * 2),
          // ゲストはブロック一覧が無い（空集合）
          viewerId != null ? getBlockedUserIds(db, viewerId) : Promise.resolve(new Set<number>()),
        ]);
        return pickRoadReportMarkers(rows, center, blocked, viewerId);
      } catch (err) {
        console.warn("[roadReport.recent] failed:", err);
        return [];
      }
    }),
});
