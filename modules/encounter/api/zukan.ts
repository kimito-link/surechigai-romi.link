/**
 * modules/encounter/api/zukan.ts
 *
 * zukan tRPC ルーター。
 * - zukan.myAreas: visitedAreas + すれ違い相手の prefecture 集計
 */

import { router, protectedProcedure, publicProcedure } from "../../../server/_core/trpc.js";
import { getDb } from "../../../server/db/connection.js";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { moderateText } from "../core/moderation.js";
import { buildModerationTarget, cleanUserText } from "../core/user-text.js";
import {
  getEncounterPrefectures,
  getDistinctEncounterPartnerCount,
  getMyTrailLocations,
  getMyVisitedAreas,
  getEncounterUsersByPrefecture,
  getCreatorsByPrefecture,
  getActivePrefecturesSummary,
  getVisitedPrefectureCounts,
  softDeleteLocation,
  updateLocationNote,
  setLocationVisibility,
} from "../db/queries.js";
import { getYearReview, getPublicYearSummaryBySlug } from "../db/year-review-queries.js";
import { getMyDataExportPage } from "../db/data-export-queries.js";
import { jstYear } from "../core/year-review.js";
import { searchPublicCreators } from "../db/creator-search.js";
import {
  suggestAccounts as suggestAccountCandidates,
  resolveRecentPersonTrail,
} from "../db/account-suggest.js";
import {
  CREATOR_SEARCH_MAX_QUERY,
  CREATOR_SEARCH_RECENT_WINDOWS_DAYS,
  normalizeCreatorSearchQuery,
  recentWindowMs,
} from "../core/creator-search.js";
/**
 * 接続元の判別。本番の tRPC の回数制限（api/trpc/[trpc].ts）と同じ順で、cf-connecting-ip・x-real-ip・x-forwarded-for の先頭を見る。
 * IPv6 もそのまま使い、複数の人が "unknown" の1枠を共有しないようにする。
 */
function getClientIp(req: { headers?: Record<string, unknown>; socket?: { remoteAddress?: string } } | undefined): string {
  const headers = req?.headers ?? {};
  const first = (value: unknown): string | undefined => {
    const raw = Array.isArray(value) ? value[0] : value;
    return typeof raw === "string" ? raw.split(",")[0]?.trim() || undefined : undefined;
  };
  return (
    first(headers["cf-connecting-ip"]) ||
    first(headers["x-real-ip"]) ||
    first(headers["x-forwarded-for"]) ||
    req?.socket?.remoteAddress ||
    "unknown"
  );
}

/** Clerk を読む候補検索の IP 上限（1時間）。キャッシュ候補は上限の外 */
const SUGGEST_KIMITO_PER_IP_PER_HOUR = 60;
const suggestKimitoHits = new Map<string, { count: number; resetAt: number }>();

function allowSuggestKimito(ip: string, now = Date.now()): boolean {
  if (suggestKimitoHits.size >= 500) {
    for (const [k, v] of suggestKimitoHits) {
      if (now >= v.resetAt) suggestKimitoHits.delete(k);
    }
    // 期限切れを消しても上限を超えたままなら、期限が近いものから消して Map が増え続けないようにする
    if (suggestKimitoHits.size >= 500) {
      const oldest = [...suggestKimitoHits.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
      for (const [k] of oldest.slice(0, suggestKimitoHits.size - 499)) suggestKimitoHits.delete(k);
    }
  }
  const key = ip || "unknown";
  const hit = suggestKimitoHits.get(key);
  if (!hit || now >= hit.resetAt) {
    suggestKimitoHits.set(key, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return true;
  }
  if (hit.count >= SUGGEST_KIMITO_PER_IP_PER_HOUR) return false;
  hit.count += 1;
  return true;
}

export const zukanRouter = router({
  /**
   * 公開ユーザーが直近24h / リアルタイム居場所でいる都道府県（サイドナビ・図鑑マップ用）。
   */
  activePrefectures: publicProcedure.query(async () => {
    const db = await getDb();
    if (!db) return { prefectures: [], totalPeople: 0 };
    const summary = await getActivePrefecturesSummary(db);
    return {
      prefectures: summary.prefectures.map((row) => ({
        prefecture: row.prefecture,
        peopleCount: row.peopleCount,
        liveCount: row.liveCount,
      })),
      totalPeople: summary.totalPeople,
    };
  }),

  /**
   * これまでに誰かが来た都道府県（さがす画面の県の図で薄く塗る用、2026-12-26）。
   * 県のページ（creatorsByPrefecture）と同じ条件で数える。
   */
  visitedPrefectures: publicProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return { prefectures: [] };
    const viewerId = ctx.user && ctx.user.id > 0 ? ctx.user.id : undefined;
    const prefectures = await getVisitedPrefectureCounts(db, viewerId);
    return { prefectures };
  }),

  /**
   * 都道府県図鑑。
   * - 自分の訪問エリア（visitedAreas）の prefecture 集計
   * - すれ違い相手の出身 prefecture 集計
   */
  myAreas: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return { visited: [], encounterPrefectures: [], encounterPartnerCount: 0 };

    const [visited, encounterPrefectures, encounterPartnerCount] = await Promise.all([
      getMyVisitedAreas(db, ctx.user.id),
      getEncounterPrefectures(db, ctx.user.id),
      getDistinctEncounterPartnerCount(db, ctx.user.id),
    ]);

    return { visited, encounterPrefectures, encounterPartnerCount };
  }),

  /**
   * 年間ふり返り（「2026年の足あと」）。無料で見られる（課金導線の設計案 Phase 0）。
   * 年を省略すると日本時間の今年。DB 未接続でも throw せず 0 件の形を返す。
   */
  yearReview: protectedProcedure
    .input(z.object({ year: z.number().int().min(2024).max(2200).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const year = input?.year ?? jstYear();
      const db = await getDb();
      if (!db) return { review: null };
      const review = await getYearReview(db, ctx.user.id, year);
      return { review };
    }),

  /**
   * 公開ページ /u/<slug> の「〇〇年の足あと」まとめ（誰でも見られる）。
   * 見せてよい足あとの規則は ogp.getTrailBySlug と同じ（db/year-review-queries.ts）。
   * 見せられない・DB 未接続のときは { summary: null }（ページ本体の表示は止めない）。
   */
  publicYearSummary: publicProcedure
    .input(
      z.object({
        slug: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
        year: z.number().int().min(2024).max(2200).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const year = input.year ?? jstYear();
      const db = await getDb();
      if (!db) return { summary: null };
      const viewerId = ctx.user && ctx.user.id > 0 ? ctx.user.id : null;
      const summary = await getPublicYearSummaryBySlug(db, input.slug, year, viewerId);
      return { summary };
    }),

  /**
   * 自分の足あとの生データ書き出し（JSON・全期間・無料）。docs/ENTITLEMENTS.md。
   * 1回で最大 DATA_EXPORT_PAGE_SIZE 件。nextCursor が null になるまで呼び直す。
   * プレミアム判定はしない（課金の有無に関係なく、自分のデータはいつでも持ち出せる）。
   */
  exportMyData: protectedProcedure
    .input(z.object({ cursor: z.number().int().min(0).default(0) }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "いまは書き出せません" });
      return getMyDataExportPage(db, ctx.user.id, input.cursor);
    }),

  /**
   * 自分の正確な足あと。
   * lat/lng/accuracyM は本人の軌跡表示だけに使い、他ユーザーには公開しない。
   */
  myTrail: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(500).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { locations: [] };

      const locations = await getMyTrailLocations(db, ctx.user.id, input?.limit ?? 120);
      return { locations };
    }),

  /**
   * 自分の足あと1件を削除（ソフト削除）。
   */
  deleteLocation: protectedProcedure
    .input(z.object({ locationId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { ok: false };

      const result = await softDeleteLocation(db, ctx.user.id, input.locationId);
      if (!result.ok) {
        throw new TRPCError({ code: "NOT_FOUND", message: "記録が見つかりません" });
      }
      return { ok: true };
    }),

  /**
   * 足あと1件の公開/非公開を切り替え。
   */
  setLocationVisibility: protectedProcedure
    .input(
      z.object({
        locationId: z.number().int().positive(),
        visibility: z.enum(["public", "private"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { ok: false };

      const result = await setLocationVisibility(
        db,
        ctx.user.id,
        input.locationId,
        input.visibility,
      );
      if (!result.ok) {
        throw new TRPCError({ code: "NOT_FOUND", message: "記録が見つかりません" });
      }
      return { ok: true, visibility: input.visibility };
    }),

  /**
   * 足あと1件に「その場所のメモ」を保存（本人のみ）。
   *
   * 設計は docs/place-info-DESIGN.md。要点:
   * - encounter.checkIn には絶対に相乗りさせない。モデレーションは最悪10秒かかり、
   *   チェックイン経路は既にレイテンシ管理が厳しい（encounter.ts の Serverless 警告参照）。
   * - 両方空で保存＝メモ削除。専用の delete は作らない。
   */
  updateLocationNote: protectedProcedure
    .input(
      z.object({
        locationId: z.number().int().positive(),
        placeName: z.string().max(120).optional(),
        note: z.string().max(140).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "DB未接続" });
      }

      const placeName = cleanUserText(input.placeName);
      const note = cleanUserText(input.note);

      // 公開設定によっては他の利用者にも表示されるためモデレーションを通す。
      // 空欄だけのとき（＝メモ削除）は呼ばない（無料枠の無駄遣いを避ける）。
      const moderationTarget = buildModerationTarget(placeName, note);
      if (moderationTarget) {
        const moderation = await moderateText(moderationTarget, {
          groqApiKey: process.env.GROQ_API_KEY,
          geminiApiKey: process.env.GEMINI_API_KEY,
        });
        if (moderation.rejected) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "使えない表現が含まれています。言い換えてお試しください",
          });
        }
      }

      const result = await updateLocationNote(
        db,
        ctx.user.id,
        input.locationId,
        placeName,
        note,
      );
      if (!result.ok) {
        throw new TRPCError({ code: "NOT_FOUND", message: "記録が見つかりません" });
      }
      return { ok: true, placeName, note };
    }),

  /**
   * 指定した都道府県のすれ違いユーザー一覧
   */
  encounterUsersByPrefecture: protectedProcedure
    .input(z.object({ prefecture: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { users: [] };

      const users = await getEncounterUsersByPrefecture(
        db,
        ctx.user.id,
        input.prefecture
      );
      return { users };
    }),

  /**
   * 指定都道府県に記録があるクリエイター一覧（公開・未ログインでも閲覧可）。
   */
  creatorsByPrefecture: publicProcedure
    .input(z.object({ prefecture: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { creators: [] };

      const viewerId = ctx.user && ctx.user.id > 0 ? ctx.user.id : undefined;
      const creators = await getCreatorsByPrefecture(db, input.prefecture, viewerId);
      return { creators };
    }),

  /**
   * さがす画面の検索（公開・未ログインでも可）。X の ID・表示名・市区町村と属性で人を探す。
   * 検索語も属性も無いときは、直近24時間に足あとを残した人を返す。
   */
  searchCreators: publicProcedure
    .input(
      z.object({
        query: z.string().max(CREATOR_SEARCH_MAX_QUERY * 2).optional(),
        category: z.string().max(32).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { creators: [], recentWindowDays: null };

      const viewerUserId = ctx.user && ctx.user.id > 0 ? ctx.user.id : undefined;
      const isBrowse = !normalizeCreatorSearchQuery(input.query) && !input.category;
      if (!isBrowse) {
        const creators = await searchPublicCreators(db, {
          query: input.query,
          category: input.category,
          viewerUserId,
        });
        return { creators, recentWindowDays: null };
      }
      // 何も入れていないとき: 24時間→7日→30日と広げ、誰かいた範囲で返す
      for (const days of CREATOR_SEARCH_RECENT_WINDOWS_DAYS) {
        const creators = await searchPublicCreators(db, {
          viewerUserId,
          recentWindowMs: recentWindowMs(days),
        });
        if (creators.length > 0) return { creators, recentWindowDays: days };
      }
      return { creators: [], recentWindowDays: null };
    }),

  /**
   * 打っている途中のアカウント候補（写真・表示名・@ID）。
   * 無料の出どころだけ（覚えている @ID・kimito.link 登録者）。有料の X Search は使わない。
   * ★公開の県一覧・人数には出さない。さがす欄を使っている本人向け。
   */
  suggestAccounts: publicProcedure
    .input(z.object({ query: z.string().max(CREATOR_SEARCH_MAX_QUERY * 2) }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      const ip = getClientIp(ctx.req);
      const viewerUserId = ctx.user && ctx.user.id > 0 ? ctx.user.id : undefined;
      const result = await suggestAccountCandidates(db, input.query, {
        allowKimitoRemote: () => allowSuggestKimito(ip),
        viewerUserId,
      });
      return { candidates: result.candidates, kimitoUnavailable: result.kimitoUnavailable };
    }),

  /**
   * 「最近見た人」を押したとき、いまも公開の足あとページかを DB だけで確かめる（公開・未ログインでも可）。
   */
  recentPersonTrail: publicProcedure
    .input(
      z.object({
        username: z.string().max(CREATOR_SEARCH_MAX_QUERY * 2),
        shareSlug: z.string().max(32).nullable().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      const viewerUserId = ctx.user && ctx.user.id > 0 ? ctx.user.id : undefined;
      return resolveRecentPersonTrail(db, input, viewerUserId);
    }),
});
