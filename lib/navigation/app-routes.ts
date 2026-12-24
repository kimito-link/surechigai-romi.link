/**
 * 内部ナビゲーション用の型定義とユーティリティ
 * v6.38: 型安全なナビゲーション関数を追加
 * 
 * アプリ内のルーティングを型安全に管理します。
 */

import { Platform } from "react-native";
import { router, type Href } from "expo-router";

// ============================================
// ルート定義
// ============================================

/**
 * 静的ルート（パラメータなし）
 */
export const STATIC_ROUTES = {
  // タブ画面
  HOME: "/(tabs)",
  HOME_ROOT: "/",
  CREATE_TAB: "/(tabs)/create",
  CHECKIN_TAB: "/(tabs)/checkin",
  ZUKAN_TAB: "/(tabs)/zukan",
  MAP_TAB: "/(tabs)/map",
  MYPAGE_TAB: "/(tabs)/mypage",

  // 認証関連
  OAUTH: "/oauth",
  LOGIN_GUIDE: "/auth/kimito-link",
  LOGOUT: "/logout",
  SPECIAL_THANKS: "/special-thanks",
  /** みんなの居場所（地図＋近い順リスト）。タブの1つ。実体は app/(tabs)/nearby.tsx */
  NEARBY: "/(tabs)/nearby",
  PREMIUM: "/premium",
  REVIEW: "/review",
  TERMS: "/terms",
  PRIVACY: "/privacy",
  SUPPORT: "/support",
  DELETION: "/deletion",
  /** 忘れ物さがし（app/lost.tsx、2026-12-23） */
  LOST: "/lost",
  
  // 設定関連
  SETTINGS: "/settings",
  NOTIFICATION_SETTINGS: "/notification-settings",
  PROFILE_EDIT: "/profile/edit",
  HELP: "/help",
  ACHIEVEMENTS: "/achievements",
  API_USAGE: "/admin/api-usage",
  ADMIN: "/admin",
  
  // その他
  TEMPLATES: "/templates",
  CREATE: "/create",
  ONBOARDING: "/onboarding",
  TUTORIAL: "/tutorial",
  INSTALL_INSTRUCTIONS: "/install-instructions",
} as const;

/**
 * 動的ルート（パラメータあり）
 */
export const DYNAMIC_ROUTES = {
  // イベント関連
  EVENT_DETAIL: "/event/[id]",
  EDIT_CHALLENGE: "/edit-challenge/[id]",
  ACHIEVEMENT: "/achievement/[id]",
  DASHBOARD: "/dashboard/[id]",
  MANAGE_COMMENTS: "/manage-comments/[id]",
  COLLABORATORS: "/collaborators/[id]",
  INVITE: "/invite/[id]",
  
  // プロフィール関連
  PROFILE: "/profile/[userId]",
  FOLLOWING: "/following",
  FOLLOWERS: "/followers",
  
  // メッセージ関連
  MESSAGES: "/messages/[id]",
  
  // その他
  JOIN: "/join/[code]",
  REMINDERS: "/reminders/[id]",

  // すれ違ひ通信固有
  ZUKAN_PREFECTURE: "/zukan/[prefecture]",
  PUBLIC_TRAIL: "/u/[slug]",
} as const;

// ============================================
// 型定義
// ============================================

export type StaticRoute = typeof STATIC_ROUTES[keyof typeof STATIC_ROUTES];
export type DynamicRoute = typeof DYNAMIC_ROUTES[keyof typeof DYNAMIC_ROUTES];

/**
 * ルートパラメータの型定義
 */
export type RouteParams = {
  // 静的ルート
  [STATIC_ROUTES.HOME]: undefined;
  [STATIC_ROUTES.HOME_ROOT]: undefined;
  [STATIC_ROUTES.CREATE_TAB]: undefined;
  [STATIC_ROUTES.CHECKIN_TAB]: undefined;
  [STATIC_ROUTES.ZUKAN_TAB]: undefined;
  [STATIC_ROUTES.MAP_TAB]: { focus?: string; municipality?: string } | undefined;
  [STATIC_ROUTES.MYPAGE_TAB]: undefined;
  [STATIC_ROUTES.OAUTH]: undefined;
  [STATIC_ROUTES.LOGIN_GUIDE]: { returnTo?: string; mode?: "same" | "switch" } | undefined;
  [STATIC_ROUTES.LOGOUT]: undefined;
  [STATIC_ROUTES.SPECIAL_THANKS]: undefined;
  [STATIC_ROUTES.PREMIUM]: undefined;
  [STATIC_ROUTES.REVIEW]: undefined;
  [STATIC_ROUTES.SETTINGS]: undefined;
  [STATIC_ROUTES.NOTIFICATION_SETTINGS]: undefined;
  [STATIC_ROUTES.PROFILE_EDIT]: undefined;
  [STATIC_ROUTES.HELP]: undefined;
  [STATIC_ROUTES.ACHIEVEMENTS]: undefined;
  [STATIC_ROUTES.API_USAGE]: undefined;
  [STATIC_ROUTES.TEMPLATES]: undefined;
  [STATIC_ROUTES.CREATE]: undefined;
  [STATIC_ROUTES.ONBOARDING]: undefined;
  [STATIC_ROUTES.TUTORIAL]: undefined;
  [STATIC_ROUTES.INSTALL_INSTRUCTIONS]: undefined;
  
  // 動的ルート
  [DYNAMIC_ROUTES.EVENT_DETAIL]: { id: string | number };
  [DYNAMIC_ROUTES.EDIT_CHALLENGE]: { id: string | number };
  [DYNAMIC_ROUTES.ACHIEVEMENT]: { id: string | number };
  [DYNAMIC_ROUTES.DASHBOARD]: { id: string | number };
  [DYNAMIC_ROUTES.MANAGE_COMMENTS]: { id: string | number };
  [DYNAMIC_ROUTES.COLLABORATORS]: { id: string | number };
  [DYNAMIC_ROUTES.INVITE]: { id: string | number };
  [DYNAMIC_ROUTES.PROFILE]: { userId: string | number };
  [DYNAMIC_ROUTES.FOLLOWING]: { userId: string | number };
  [DYNAMIC_ROUTES.FOLLOWERS]: { userId: string | number };
  [DYNAMIC_ROUTES.MESSAGES]: { id: string | number; challengeId?: string | number };
  [DYNAMIC_ROUTES.JOIN]: { code: string };
  [DYNAMIC_ROUTES.REMINDERS]: { id: string | number };
  [DYNAMIC_ROUTES.ZUKAN_PREFECTURE]: { prefecture: string };
  [DYNAMIC_ROUTES.PUBLIC_TRAIL]: { slug: string };
};

// ============================================
// ナビゲーション関数
// ============================================

/**
 * 型安全なナビゲーション関数
 */
export const navigate = {
  // タブ画面
  toHome: () => {
    console.log("[Navigation] Navigating to home");
    router.push(STATIC_ROUTES.HOME as never);
  },
  
  toCreateTab: () => {
    console.log("[Navigation] Navigating to create tab");
    router.push(STATIC_ROUTES.CREATE_TAB as never);
  },
  
  toMypageTab: () => {
    console.log("[Navigation] Navigating to mypage tab");
    router.push(STATIC_ROUTES.MYPAGE_TAB as never);
  },

  toNearby: () => {
    router.push(STATIC_ROUTES.NEARBY as never);
  },

  toCheckinTab: () => {
    console.log("[Navigation] Navigating to checkin tab");
    router.push(STATIC_ROUTES.CHECKIN_TAB as never);
  },

  toZukanTab: () => {
    console.log("[Navigation] Navigating to zukan tab");
    router.push(STATIC_ROUTES.ZUKAN_TAB as never);
  },

  toMapTab: (params?: { focus?: string; municipality?: string }) => {
    console.log("[Navigation] Navigating to map tab");
    if (params?.focus || params?.municipality) {
      router.push({ pathname: STATIC_ROUTES.MAP_TAB, params } as never);
    } else {
      router.push(STATIC_ROUTES.MAP_TAB as never);
    }
  },

  // 図鑑 都道府県別クリエイター一覧（動的）
  toZukanPrefecture: (prefecture: string) => {
    console.log(`[Navigation] Navigating to zukan prefecture: ${prefecture}`);
    router.push({ pathname: DYNAMIC_ROUTES.ZUKAN_PREFECTURE, params: { prefecture } } as never);
  },

  // 公開共有軌跡ページ（動的）
  toPublicTrail: (slug: string) => {
    console.log(`[Navigation] Navigating to public trail: ${slug}`);
    router.push({ pathname: DYNAMIC_ROUTES.PUBLIC_TRAIL, params: { slug } } as never);
  },

  toMypageWithReturn: (returnTo: string) => {
    console.log(`[Navigation] Navigating to mypage with return: ${returnTo}`);
    router.push({ pathname: STATIC_ROUTES.MYPAGE_TAB, params: { returnTo } } as never);
  },
  
  // 認証関連
  toOAuth: () => {
    console.log("[Navigation] Navigating to OAuth");
    router.push(STATIC_ROUTES.OAUTH as never);
  },

  toLoginGuide: (params?: { returnTo?: string; mode?: "same" | "switch" }) => {
    console.log("[Navigation] Navigating to login guide");
    router.push({ pathname: STATIC_ROUTES.LOGIN_GUIDE, params: params ?? {} } as never);
  },
  
  /** 利用規約（app/terms.tsx）。ログイン前の EULA 同意ゲートから開く */
  toTerms: () => {
    router.push(STATIC_ROUTES.TERMS as never);
  },

  /**
   * アプリ自身のページ（利用規約・プライバシー・サポート・データ削除）をアプリ内で開く。
   * Web 版（Safari / Chrome）を開くとログインが引き継がれないため（lib/navigation/in-app-page-link.ts）。
   */
  toAppPage: (route: "/terms" | "/privacy" | "/support" | "/deletion") => {
    router.push(route as never);
  },

  toLogout: () => {
    console.log("[Navigation] Navigating to logout");
    router.push(STATIC_ROUTES.LOGOUT as never);
  },

  toSpecialThanks: () => {
    console.log("[Navigation] Navigating to special thanks");
    router.push(STATIC_ROUTES.SPECIAL_THANKS as never);
  },

  /** entry は課金ファネルの入口（modules/encounter/core/funnel.ts の FUNNEL_ENTRIES）。 */
  toPremium: (entry?: string) => {
    console.log("[Navigation] Navigating to premium");
    // onPress に直接渡されるとイベントが入ってくるので、文字列のときだけ付ける
    const href =
      typeof entry === "string"
        ? `${STATIC_ROUTES.PREMIUM}?entry=${encodeURIComponent(entry)}`
        : STATIC_ROUTES.PREMIUM;
    router.push(href as never);
  },

  /** 年間ふり返り（app/review.tsx） */
  toReview: (from?: string, year?: number) => {
    const params: Record<string, string> = {};
    if (from) params.from = from;
    // 1月前半は「前の年」をふり返るので、年を明示して渡す（modules/encounter/core/year-review-season.ts）
    if (year) params.year = String(year);
    router.push(
      (Object.keys(params).length > 0 ? { pathname: STATIC_ROUTES.REVIEW, params } : STATIC_ROUTES.REVIEW) as never,
    );
  },

  /** 道の状況（直近3時間）の公開ページ（app/road.tsx） */
  toRoad: (from?: string) => {
    router.push((from ? { pathname: "/road", params: { from } } : "/road") as never);
  },

  /** イベント当日の「会場のいま」（app/events.tsx） */
  toEvents: (from?: string) => {
    router.push((from ? { pathname: "/events", params: { from } } : "/events") as never);
  },
  
  /** 忘れ物さがし（app/lost.tsx） */
  toLost: () => {
    router.push(STATIC_ROUTES.LOST as never);
  },

  // 設定関連
  toSettings: () => {
    console.log("[Navigation] Navigating to settings");
    router.push(STATIC_ROUTES.SETTINGS as never);
  },
  
  toNotificationSettings: () => {
    console.log("[Navigation] Navigating to notification settings");
    router.push(STATIC_ROUTES.NOTIFICATION_SETTINGS as never);
  },
  
  toProfileEdit: () => {
    console.log("[Navigation] Navigating to profile edit");
    router.push(STATIC_ROUTES.PROFILE_EDIT as never);
  },
  
  toHelp: () => {
    console.log("[Navigation] Navigating to help");
    router.push(STATIC_ROUTES.HELP as never);
  },
  
  toAchievements: () => {
    console.log("[Navigation] Navigating to achievements");
    router.push(STATIC_ROUTES.ACHIEVEMENTS as never);
  },
  
toApiUsage: () => {
    console.log("[Navigation] Navigating to api-usage");
    router.push(STATIC_ROUTES.API_USAGE as never);
  },
  
  toAdmin: () => {
    console.log("[Navigation] Navigating to admin dashboard");
    router.push(STATIC_ROUTES.ADMIN as never);
  },
  
  // 管理画面（動的パス）
  toAdminPath: (path: string) => {
    console.log(`[Navigation] Navigating to admin path: ${path}`);
    router.push(path as never);
  },
  
  toAdminChallenge: (id: number | string) => {
    console.log(`[Navigation] Navigating to admin challenge: ${id}`);
    router.push(`/challenge/${id}` as never);
  },
  
  // その他静的ルート
  toTemplates: () => {
    console.log("[Navigation] Navigating to templates");
    router.push(STATIC_ROUTES.TEMPLATES as never);
  },
  
  toCreate: () => {
    console.log("[Navigation] Navigating to create");
    router.push(STATIC_ROUTES.CREATE as never);
  },
  
  toCreateWithTemplate: (template: {
    id: number;
    goalType: string;
    goalValue: number;
    goalUnit: string;
    eventType: string;
    ticketPresale?: string | null;
    ticketDoor?: string | null;
  }) => {
    console.log(`[Navigation] Navigating to create with template: ${template.id}`);
    router.push({
      pathname: STATIC_ROUTES.CREATE_TAB,
      params: {
        templateId: template.id,
        goalType: template.goalType,
        goalValue: template.goalValue,
        goalUnit: template.goalUnit,
        eventType: template.eventType,
        ticketPresale: template.ticketPresale || "",
        ticketDoor: template.ticketDoor || "",
      },
    } as never);
  },
  
  // イベント関連（動的）
  toEventDetail: (id: string | number) => {
    console.log(`[Navigation] Navigating to event detail: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.EVENT_DETAIL, params: { id: String(id) } } as never);
  },
  
  toEventDetailWithInvite: (id: string | number, inviteCode: string) => {
    console.log(`[Navigation] Navigating to event detail with invite: ${id}, code: ${inviteCode}`);
    router.push({ pathname: DYNAMIC_ROUTES.EVENT_DETAIL, params: { id: String(id), inviteCode } } as never);
  },
  
  toEditChallenge: (id: string | number) => {
    console.log(`[Navigation] Navigating to edit challenge: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.EDIT_CHALLENGE, params: { id: String(id) } } as never);
  },
  
  toAchievement: (id: string | number) => {
    console.log(`[Navigation] Navigating to achievement: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.ACHIEVEMENT, params: { id: String(id) } } as never);
  },
  
  toDashboard: (id: string | number) => {
    console.log(`[Navigation] Navigating to dashboard: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.DASHBOARD, params: { id: String(id) } } as never);
  },
  
  toManageComments: (id: string | number) => {
    console.log(`[Navigation] Navigating to manage comments: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.MANAGE_COMMENTS, params: { id: String(id) } } as never);
  },
  
  toCollaborators: (id: string | number) => {
    console.log(`[Navigation] Navigating to collaborators: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.COLLABORATORS, params: { id: String(id) } } as never);
  },
  
  toInvite: (id: string | number) => {
    console.log(`[Navigation] Navigating to invite: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.INVITE, params: { id: String(id) } } as never);
  },
  
  // プロフィール関連（動的）
  toProfile: (userId: string | number) => {
    console.log(`[Navigation] Navigating to profile: ${userId}`);
    router.push({ pathname: DYNAMIC_ROUTES.PROFILE, params: { userId: String(userId) } } as never);
  },
  
  toFollowing: (userId: string | number) => {
    console.log(`[Navigation] Navigating to following: ${userId}`);
    router.push({ pathname: DYNAMIC_ROUTES.FOLLOWING, params: { userId: String(userId) } } as never);
  },
  
  toFollowers: (userId: string | number) => {
    console.log(`[Navigation] Navigating to followers: ${userId}`);
    router.push({ pathname: DYNAMIC_ROUTES.FOLLOWERS, params: { userId: String(userId) } } as never);
  },
  
  // メッセージ関連（動的）
  toMessages: (id: string | number, challengeId?: string | number) => {
    console.log(`[Navigation] Navigating to messages: ${id}, challengeId: ${challengeId}`);
    const params: Record<string, string> = { id: String(id) };
    if (challengeId !== undefined) {
      params.challengeId = String(challengeId);
    }
    router.push({ pathname: DYNAMIC_ROUTES.MESSAGES, params } as never);
  },
  
  // その他動的ルート
  toJoin: (code: string) => {
    console.log(`[Navigation] Navigating to join: ${code}`);
    router.push({ pathname: DYNAMIC_ROUTES.JOIN, params: { code } } as never);
  },
  
  toReminders: (id: string | number) => {
    console.log(`[Navigation] Navigating to reminders: ${id}`);
    router.push({ pathname: DYNAMIC_ROUTES.REMINDERS, params: { id: String(id) } } as never);
  },

  toInstallInstructions: () => {
    console.log("[Navigation] Navigating to install instructions");
    router.push(STATIC_ROUTES.INSTALL_INSTRUCTIONS as never);
  },

  /**
   * タブバー/サイドナビの配列駆動ナビゲーション用の汎用ヘルパー。
   * `Href` 型（expo-router）をそのまま受け取って push する。
   * 個別の toXxx() が存在するルートはそちらを優先すること。
   */
  toTabPath: (href: Href) => {
    if (typeof href === "string" && !isValidAppRoute(href)) {
      console.error(`[Navigation] Invalid tab path: ${href}`);
      return;
    }
    console.log(`[Navigation] Navigating to tab path: ${String(href)}`);
    router.push(href as never);
  },

  /**
   * タブ外の画面の下のメニューから、タブへ戻る。
   * アプリで push するとタブの画面が積み重なり、戻るたびに同じタブが出る。
   * dismissTo は積んだ画面を閉じてタブに戻る（無ければ開く）。Web は URL が変わるだけなので push のまま。
   */
  toTabFromStack: (href: Href) => {
    if (typeof href === "string" && !isValidAppRoute(href)) {
      console.error(`[Navigation] Invalid tab path: ${href}`);
      return;
    }
    if (Platform.OS === "web") router.push(href as never);
    else router.dismissTo(href as never);
  },


  toEditParticipation: (participationId: string | number, challengeId: string | number) => {
    console.log(`[Navigation] Navigating to edit participation: ${participationId}, challengeId: ${challengeId}`);
    router.push({ pathname: "/edit-participation/[id]", params: { id: String(participationId), challengeId: String(challengeId) } } as never);
  },
  
  // 戻る
  back: () => {
    console.log("[Navigation] Going back");
    router.back();
  },
};

/**
 * 戻る関数
 */
export const navigateBack = () => {
  console.log("[Navigation] Going back");
  /* ★2026-12-23 全アプリ点検: 通知・共有リンク・ストアから相手のページ（/u/<slug>）を直接開くと
     前の画面が無く、router.back() は何もしない（矢印を押しても無反応＝「戻りにくい」）。
     戻る先が無いときはホームへ置き換える。 */
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(STATIC_ROUTES.HOME_ROOT as never);
};

/**
 * 型安全なリプレース関数（履歴を置き換え）
 */
export const navigateReplace = {
  toHome: () => {
    console.log("[Navigation] Replacing to home");
    router.replace(STATIC_ROUTES.HOME as never);
  },
  
  toHomeRoot: () => {
    console.log("[Navigation] Replacing to home root");
    router.replace(STATIC_ROUTES.HOME_ROOT as never);
  },
  
  toMypageTab: () => {
    console.log("[Navigation] Replacing to mypage tab");
    router.replace(STATIC_ROUTES.MYPAGE_TAB as never);
  },

  toZukanTab: () => {
    console.log("[Navigation] Replacing to zukan tab");
    router.replace(STATIC_ROUTES.ZUKAN_TAB as never);
  },

  // 動的ルートへのリプレース
  withUrl: (url: string) => {
    console.log(`[Navigation] Replacing to: ${url}`);
    if (!isValidAppRoute(url)) {
      console.error(`[Navigation] Invalid route for replace: ${url}`);
      return;
    }
    router.replace(url as never);
  },
};

// ============================================
// バリデーション
// ============================================

/**
 * ルートが有効かどうかを検証
 */
export function isValidAppRoute(path: string): boolean {
  // 相対パスは禁止
  if (!path.startsWith("/")) {
    console.warn(`[Navigation] Invalid route (must start with /): ${path}`);
    return false;
  }
  
  // 外部URLは禁止
  if (path.startsWith("http://") || path.startsWith("https://")) {
    console.warn(`[Navigation] External URL passed to app route: ${path}`);
    return false;
  }
  
  return true;
}

/**
 * 動的ルートのパラメータを検証
 */
export function validateRouteParams(route: string, params: Record<string, unknown>): boolean {
  // IDパラメータの検証
  if (route.includes("[id]") && params.id !== undefined) {
    const id = params.id;
    if (typeof id !== "string" && typeof id !== "number") {
      console.warn(`[Navigation] Invalid id param type: ${typeof id}`);
      return false;
    }
    if (typeof id === "number" && (isNaN(id) || id < 0)) {
      console.warn(`[Navigation] Invalid id param value: ${id}`);
      return false;
    }
  }
  
  // userIdパラメータの検証
  if (route.includes("[userId]") && params.userId !== undefined) {
    const userId = params.userId;
    if (typeof userId !== "string" && typeof userId !== "number") {
      console.warn(`[Navigation] Invalid userId param type: ${typeof userId}`);
      return false;
    }
  }
  
  return true;
}

// ============================================
// 後方互換性のためのエクスポート
// ============================================

/**
 * @deprecated APP_ROUTESは非推奨です。STATIC_ROUTESとDYNAMIC_ROUTESを使用してください。
 */
export const APP_ROUTES = {
  ...STATIC_ROUTES,
  EVENT_DETAIL: (id: number | string) => `/event/${id}` as const,
  CHALLENGE_DETAIL: (id: number | string) => `/challenge/${id}` as const,
} as const;

/**
 * @deprecated routesは非推奨です。navigateを使用してください。
 */
export const routes = {
  home: () => STATIC_ROUTES.HOME,
  createChallenge: () => STATIC_ROUTES.CREATE,
  mypage: () => STATIC_ROUTES.MYPAGE_TAB,
  eventDetail: (id: number | string) => `/event/${id}`,
  challengeDetail: (id: number | string) => `/challenge/${id}`,
  settings: () => STATIC_ROUTES.SETTINGS,
  notificationSettings: () => STATIC_ROUTES.NOTIFICATION_SETTINGS,
  login: () => STATIC_ROUTES.OAUTH,
  onboarding: () => STATIC_ROUTES.ONBOARDING,
  tutorial: () => STATIC_ROUTES.TUTORIAL,
} as const;
