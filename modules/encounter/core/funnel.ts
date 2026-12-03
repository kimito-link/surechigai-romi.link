/**
 * 課金ファネルの段階 (step) と入口 (entry) の許可リスト。
 *
 * サーバーは外から来た値をここで正規化してから数える。未知の値は null を返し、
 * 呼び出し側は何もしない（任意の文字列でテーブルの行を増やされないため）。
 * DB や外部依存を import しない純関数に保つこと。
 */
export const FUNNEL_STEPS = [
  "share_view",
  "signup",
  "first_checkin",
  "activated_3in7",
  "review_view",
  "review_share",
  "paywall_view",
  "checkout_start",
  "purchase",
  "cancel",
] as const;

export const FUNNEL_ENTRIES = ["mypage_tile", "in_context", "year_review", "notice", "none"] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];
export type FunnelEntry = (typeof FUNNEL_ENTRIES)[number];

export type FunnelEvent = { step: FunnelStep; entry: FunnelEntry };

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

/**
 * step は必須。entry は省略（undefined / null）なら "none"。
 * どちらかが許可リスト外なら null。
 */
export function normalizeFunnelEvent(input: { step: unknown; entry?: unknown }): FunnelEvent | null {
  if (!isOneOf(FUNNEL_STEPS, input.step)) return null;
  const rawEntry = input.entry ?? "none";
  if (!isOneOf(FUNNEL_ENTRIES, rawEntry)) return null;
  return { step: input.step, entry: rawEntry };
}

/** 日本時間の日付 (YYYY-MM-DD)。 */
export function funnelDayJst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
