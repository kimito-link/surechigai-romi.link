/** 全ページ監査 — ルート定義 */

export type AuditRoute = {
  path: string;
  label: string;
  /** 本文に含まれるべき文言（いずれか） */
  expectText: RegExp;
  /** ゲストでアクセス可 */
  guestOk: boolean;
  /** 認証必須（guest では skip or ログイン誘導のみ） */
  authPreferred?: boolean;
  /** Clerk iframe 等 — ヘッダー被りチェックを省略 */
  skipHeaderOverlap?: boolean;
  /** console.error 監視を省略（Clerk / 静的 LP 等） */
  skipSmokeClean?: boolean;
  /** 開いたあと自動で別サイト（X のログイン）へ移る。同じタブで次のルートを開くと goto が ERR_ABORTED になるので、別タブで監査する */
  leavesSite?: boolean;
};

export const TAB_ROUTES: AuditRoute[] = [
  {
    path: "/",
    label: "ポスト",
    // ★説明の文はよく書き換わる（12/5 だけで2回変わり本番 E2E が赤になった）。
    //   CLAUDE.md ディレクティブ 1.5 が「最重要コピー」と決めているヒーローの「を、刻む。」を先頭に置く（残りはログイン後の画面用）。
    expectText: /を、刻む。|仲間と交差|足あと公開中|封筒と足あと|移動の足あと/,
    guestOk: true,
  },
  {
    path: "/checkin",
    label: "チェックイン",
    expectText: /今いる場所を、\s*あとで行ける精度で残す|現在地を記録する/,
    guestOk: true,
  },
  {
    path: "/zukan",
    label: "現在地",
    expectText: /県をタップして|現在地でつながる|あなたの記録/,
    guestOk: true,
  },
  {
    path: "/map",
    label: "軌跡",
    expectText: /足あとが地図に刻まれ|移動の軌跡|足あと.*件を記録中/,
    guestOk: true,
  },
  {
    path: "/mypage",
    label: "マイページ",
    expectText: /足あとと公開範囲|プロフィール|いまやること/,
    guestOk: true,
  },
];

export const EXTRA_ROUTES: AuditRoute[] = [
  { path: "/sign-in", label: "サインイン", expectText: /./, guestOk: true, skipHeaderOverlap: true, skipSmokeClean: true },
  { path: "/lp/", label: "LP", expectText: /君斗|すれ違|kimito/i, guestOk: true, skipHeaderOverlap: true, skipSmokeClean: true },
  {
    path: "/auth/kimito-link",
    label: "Xログイン案内",
    expectText: /.*/,
    guestOk: true,
    leavesSite: true,
    skipHeaderOverlap: true,
    skipSmokeClean: true,
  },
  {
    path: "/install-instructions",
    label: "PWAインストール",
    expectText: /インストール|ホーム画面|PWA/i,
    guestOk: true,
    skipSmokeClean: true,
  },
  {
    path: "/zukan/東京都",
    label: "都道府県別（東京）",
    // ヘッダーの題「東京都のクリエイター」に当たるとヘッダーの下と判定されるので、本文の見出しだけに当てる（2026-12-29）
    expectText: /で参加しているクリエイター|都道府県別/,
    guestOk: true,
  },
  {
    path: "/visit",
    label: "グループ訪問",
    expectText: /グループ内の訪問を見える化|GROUP VISIT/,
    guestOk: true,
    skipSmokeClean: true,
  },
];

/** ErrorBoundary / 致命的 inline エラー検出用 */
export const FATAL_ERROR_PATTERNS = [
  /^エラーが発生しました$/,
  /予期しないエラーが発生しました/,
];
