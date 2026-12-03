/**
 * server/routers/funnel.ts
 *
 * 課金ファネルの日次件数を1つ数える。ログイン前の段階（share_view 等）も数えるので公開。
 * 個人IDは受け取らず保存もしない。不正値・DB未接続・DBエラーはすべて黙って無視する
 * （計測の失敗で利用者の操作を止めない）。
 */
import { z } from "zod";
import { sql } from "drizzle-orm";
import { publicProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db/connection.js";
import { funnelDaily } from "../../drizzle/schema/index.js";
import { funnelDayJst, normalizeFunnelEvent } from "../../modules/encounter/core/funnel.js";

export const funnelRouter = router({
  track: publicProcedure
    .input(
      z.object({
        step: z.string().max(32),
        entry: z.string().max(32).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const event = normalizeFunnelEvent(input);
      if (!event) return { ok: true as const };
      try {
        const db = await getDb();
        if (!db) return { ok: true as const };
        await db
          .insert(funnelDaily)
          .values({ day: funnelDayJst(), step: event.step, entry: event.entry, count: 1 })
          .onConflictDoUpdate({
            target: [funnelDaily.day, funnelDaily.step, funnelDaily.entry],
            set: { count: sql`${funnelDaily.count} + 1` },
          });
      } catch {
        // 計測は best-effort。失敗しても利用者には影響させない。
      }
      return { ok: true as const };
    }),
});
