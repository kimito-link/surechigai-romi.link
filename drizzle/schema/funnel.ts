/**
 * funnel_daily — 課金ファネルの日次件数。
 *
 * 「どの段階を、どの入口から、その日に何回通ったか」の数だけを持つ。
 * 個人ID（userId 等）は持たない＝退会削除の対象外で、誰の行動かは辿れない。
 * step / entry の許可値は modules/encounter/core/funnel.ts が正本。
 */
import { date, integer, pgTable, serial, unique, varchar } from "drizzle-orm/pg-core";

export const funnelDaily = pgTable(
  "funnel_daily",
  {
    id: serial("id").primaryKey(),
    /** 日本時間の日付 (YYYY-MM-DD)。 */
    day: date("day").notNull(),
    step: varchar("step", { length: 32 }).notNull(),
    entry: varchar("entry", { length: 32 }).notNull().default("none"),
    count: integer("count").notNull().default(0),
  },
  (table) => [unique("funnel_daily_day_step_entry_unique").on(table.day, table.step, table.entry)],
);

export type FunnelDaily = typeof funnelDaily.$inferSelect;
export type InsertFunnelDaily = typeof funnelDaily.$inferInsert;
