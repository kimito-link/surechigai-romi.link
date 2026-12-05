/**
 * 説明ページ（public/lp/simple/）の「はじめる」から来た人の流入元を、ログイン完了まで運ぶ。
 *
 * - /sign-in?from=x を開いたとき、許可語だけを sessionStorage に置く（同じタブの中だけ。Cookie・ID なし）。
 * - ログインが終わった画面で1回だけ取り出し、funnel の lp_signin として数える。
 * - 許可語は LP の HTML（var ok=…）と modules/encounter/core/funnel.ts の FUNNEL_ENTRIES に揃える。
 */
export const LP_SOURCES = ["x", "line", "qr", "ads", "story", "share"] as const;
// "share" は説明ページではなく、シェアカード /s/<id> → /u/<slug>?from=share から来た人（app/u/[slug].tsx が覚える）。
export type LpSource = (typeof LP_SOURCES)[number];

const KEY = "lp_signin_from";

export function normalizeLpSource(raw: unknown): LpSource | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === "string" && (LP_SOURCES as readonly string[]).includes(v) ? (v as LpSource) : null;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function session(): Store | null {
  try {
    return typeof window !== "undefined" && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function rememberLpSource(raw: unknown, store: Store | null = session()): void {
  const src = normalizeLpSource(raw);
  if (!src || !store) return;
  try {
    store.setItem(KEY, src);
  } catch {
    // 保存できなくても画面は止めない
  }
}

/** 1回だけ取り出す（取り出したら消す）。funnel の entry 名（from_x 等）で返す。 */
export function takeLpSourceEntry(store: Store | null = session()): string | null {
  if (!store) return null;
  try {
    const src = normalizeLpSource(store.getItem(KEY));
    store.removeItem(KEY);
    return src ? `from_${src}` : null;
  } catch {
    return null;
  }
}
