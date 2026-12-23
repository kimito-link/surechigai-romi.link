/**
 * ネイティブ（iOS / Android）のタブ外画面に出す「戻る＋画面名」の帯の判定（純関数）。
 *
 * ★2026-12-23: 以前は画面名（nativeTitle / headerProps.title）を渡した画面にだけ帯を出していた。
 *   相手のページ（/u/<slug>）や都道府県別の一覧（/zukan/<県>）は渡しておらず、
 *   iPhone 版 1.0.3 で「ヘッダーもメニューも無く、戻りにくい」と報告された。
 *   新しい画面でも付け忘れないよう、タブ外の画面では既定で帯を出し、
 *   画面名が無いときはアプリ名を出す。自前で戻るボタンを持つ画面だけ hideNativeSubpageBar で外す。
 */

/** 画面名が渡されなかったときに帯に出す名前 */
export const NATIVE_SUBPAGE_DEFAULT_TITLE = "すれ違ひ通信";

export type NativeSubpageBarInput = {
  platform: string;
  /** ScreenContainer の withChrome（Web の固定ヘッダー・フッターを付けるか） */
  withChrome: boolean;
  /** (tabs) の中の画面か（タブバーがあるので帯は要らない） */
  inTabs: boolean;
  nativeTitle?: string;
  headerTitle?: string;
  /** 画面側で戻るボタン付きの見出しを持っているときだけ true */
  hideNativeSubpageBar?: boolean;
};

export type NativeSubpageBarDecision = { show: boolean; title: string };

export function resolveNativeSubpageBar({
  platform,
  withChrome,
  inTabs,
  nativeTitle,
  headerTitle,
  hideNativeSubpageBar = false,
}: NativeSubpageBarInput): NativeSubpageBarDecision {
  const title = nativeTitle?.trim() || headerTitle?.trim() || NATIVE_SUBPAGE_DEFAULT_TITLE;
  const show = platform !== "web" && !withChrome && !inTabs && !hideNativeSubpageBar;
  return { show, title };
}

/**
 * 戻る。履歴が無い（通知・共有リンク・ディープリンクから直接開いた）ときはホームに置き換える。
 * router.back() は履歴が無いと何もしない（または警告だけ）ので、押しても動かないボタンになる。
 */
export function backOrReplaceHome(nav: {
  canGoBack: () => boolean;
  back: () => void;
  replaceHome: () => void;
}): "back" | "home" {
  let canGoBack = false;
  try {
    canGoBack = nav.canGoBack();
  } catch {
    canGoBack = false;
  }
  if (canGoBack) {
    nav.back();
    return "back";
  }
  nav.replaceHome();
  return "home";
}
