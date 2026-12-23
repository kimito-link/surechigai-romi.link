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
  // 地図カードを X / Threads に出した（シェアボタンが投稿画面を開けた）。北極星指標（2026-12-05）
  "map_share",
  // 公開ページ /u/<slug> を人間が開いた（middleware）。/s/<id> の share_view とは分けて数える
  "share_view_u",
  "paywall_view",
  "checkout_start",
  "purchase",
  "cancel",
  // アプリ説明ページ（public/lp/simple/）。Cookie・ID なしの日次件数だけ（2026-12-05）
  "lp_view",
  "lp_cta",
  "lp_store",
  // 説明ページの「はじめる」から来た人がログインを終えた（app/sign-in.tsx、流入元つき）
  "lp_signin",
  // 世界観版 LP（public/lp/index.html）。説明版と混ぜないよう step を分ける（2026-12-05）
  "lpw_view",
  "lpw_cta",
  // 公開ページ /road（道の状況・直近3時間）を開いた。ゲストも数える（2026-12-22）
  "road_view",
  // イベント当日の「会場のいま」画面（app/events.tsx）を開いた／「いまここにいる」を押して参加した（2026-12-22）
  "events_view",
  "event_join",
  // ホームの「推しの足あとを探す」で検索を実行した（components/post/oshi-search-entry.tsx、2026-12-22）
  "creator_search",
] as const;

export const FUNNEL_ENTRIES = [
  "mypage_tile",
  "in_context",
  "year_review",
  "notice",
  // map_share をどの画面から出したか
  "checkin",
  "mypage",
  // 忘れ物さがしの「ここで落としました」（app/lost.tsx）
  "lost_item",
  // アプリ説明ページの流入元。配る URL に ?from=x 等を付ける。許可外は "none" に寄せる（public/lp/simple/）
  "from_x",
  "from_line",
  "from_qr",
  "from_ads",
  "from_story",
  // X 等のシェアカード /s/<id> を人が開いた（middleware.ts が share_view に付け、/u/<slug>?from=share でログイン完了まで運ぶ）
  "from_share",
  // ホーム・メニューに置いた入口（road_view・creator_search で共用）
  "home",
  "menu",
  // 年末（12/1〜1/15）だけ出す「〇〇年の足あと」の入口。どこから /review に来たかを分ける（2026-12-22）
  "season_checkin",
  "season_mypage",
  "season_menu",
  // 公開ページ /u/<slug> の年まとめから「自分の〇〇年も作る」で来た
  "public_year",
  // 「会場のいま」画面への入口（メニュー／ホームのライブ中バナー）
  "event_menu",
  "event_banner",
  // イベントの当日公式ページ /e/<id>（app/e/[id].tsx、2026-12-23）。events_view と map_share に付ける
  "event_page",
  "none",
] as const;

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

/**
 * RevenueCat の webhook イベント種別 → ファネルの段階。
 * 更新(RENEWAL)や復帰(UNCANCELLATION)は「新しく買った」ではないので数えない。
 */
export function funnelStepForRevenueCatEvent(type: string): FunnelStep | null {
  if (type === "INITIAL_PURCHASE") return "purchase";
  if (type === "CANCELLATION") return "cancel";
  return null;
}

/** チェックイン直後に DB から集めた事実（その場のチェックインのみ。写真取り込みは含めない）。 */
export type CheckinFunnelFacts = {
  /** これまでのチェックイン総数（今回を含む・消した足あとも含む） */
  checkinsTotal: number;
  /** 今日（日本時間）のチェックイン数（今回を含む） */
  checkinsToday: number;
  /** 登録から7日以内にチェックインした日数（日本時間の日付で数える・今回を含む） */
  activeDaysInFirstWeek: number;
  /** 今が登録から7日以内か */
  withinFirstWeek: boolean;
};

/**
 * チェックイン1回で数える段階を決める。各段階は1人1回だけ数えるように条件を絞る:
 * - first_checkin: 総数がちょうど1
 * - activated_3in7: 登録7日以内に「3日目」のチェックインをした瞬間（その日の1回目のときだけ）
 */
export function checkinFunnelSteps(facts: CheckinFunnelFacts): FunnelStep[] {
  const steps: FunnelStep[] = [];
  if (facts.checkinsTotal === 1) steps.push("first_checkin");
  if (facts.withinFirstWeek && facts.checkinsToday === 1 && facts.activeDaysInFirstWeek === 3) {
    steps.push("activated_3in7");
  }
  return steps;
}
