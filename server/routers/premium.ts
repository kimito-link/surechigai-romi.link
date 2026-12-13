/**
 * server/routers/premium.ts
 *
 * プレミアム（月額サブスクリプション）の状態取得とデータエクスポート。
 * 設計は docs/monetization-DESIGN.md。
 *
 * 購入処理そのものはここには無い（RevenueCat のネイティブSDKがクライアントで行い、
 * 結果は webhook 経由で premium_entitlements に反映される）。
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db/connection.js";
import {
  getPremiumEntitlement,
  isUserPremium,
} from "../../modules/encounter/db/premium-queries.js";
import {
  buildRcAppUserId,
  isPremiumEffectiveOn,
} from "../../modules/encounter/core/premium-entitlement.js";
import { getMyDataExportPage } from "../../modules/encounter/db/data-export-queries.js";
import { toExportableTrailPoints } from "../../modules/encounter/core/trail-export.js";

export const premiumRouter = router({
  /**
   * 自分のプレミアム状態。
   * DB未接続でも throw せず「無料」を返す（フェイルクローズ）。
   */
  status: protectedProcedure
    .input(
      z
        .object({
          /** 呼び出し元の機種。送らない古いクライアントはアプリ扱い（ストア購入だけ有効）に倒す */
          platform: z.enum(["web", "ios", "android"]).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // RevenueCat に渡す ID（認証基盤の ID ではなく自前の users.id）。購入時の logIn に使う
      const rcAppUserId = buildRcAppUserId(ctx.user.id);
      const db = await getDb();
      if (!db) {
        return { isPremium: false, currentPeriodEnd: null, willRenew: false, platform: null, rcAppUserId };
      }
      const entitlement = await getPremiumEntitlement(db, ctx.user.id).catch(() => null);
      const row = entitlement as
        | { currentPeriodEnd?: Date | null; willRenew?: boolean; platform?: string }
        | null;
      return {
        isPremium: isPremiumEffectiveOn(row as Parameters<typeof isPremiumEffectiveOn>[0], input?.platform),
        currentPeriodEnd: row?.currentPeriodEnd ?? null,
        willRenew: row?.willRenew ?? false,
        platform: row?.platform ?? null,
        rcAppUserId,
      };
    }),

  /**
   * 足あとの書き出し（GPX / GeoJSON・全期間・プレミアム機能）。
   *
   * 無料の JSON 書き出し（zukan.exportMyData）と同じページ分けで全期間を返し、
   * GPX / GeoJSON への組み立てはクライアントの純粋関数（core/trail-export.ts）で行う。
   * 以前は1回で最新500件までしか返さず、全期間を持ち出せなかった。
   *
   * 審査でこの機能を主デモにする想定。広告非表示は新規ユーザー保護により
   * 審査員のアカウントでは差分が見えないため（docs/monetization-DESIGN.md E-1）。
   */
  exportTrailPage: protectedProcedure
    .input(z.object({ cursor: z.number().int().min(0).default(0) }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "いまは書き出せません" });
      }

      // サーバー側のゲートが正。クライアントの表示は飾りに過ぎない
      if (!(await isUserPremium(db, ctx.user.id))) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "この機能はプレミアムでご利用いただけます",
        });
      }

      const page = await getMyDataExportPage(db, ctx.user.id, input.cursor);
      return {
        points: toExportableTrailPoints(page.locations),
        nextCursor: page.nextCursor,
      };
    }),
});
