/**
 * アプリ自身の Web ページ（https://surechigai.kimito.link/terms など）へのリンクを、
 * iOS / Android ではアプリ内の画面で開く。
 *
 * ★2026-12-23: マイページの「利用規約・プライバシーポリシー・サポート」が Linking.openURL で
 *   Safari / Chrome の Web 版を開いていた。Web 版はログインが引き継がれず、
 *   ヘッダー・メニューも別物になる。同じ画面がアプリ内（app/terms.tsx 等）にあるので、そちらを開く。
 */
import { Linking, Platform } from "react-native";
import { APP_ORIGIN } from "@/lib/site-urls";
import { navigate } from "@/lib/navigation/app-routes";

/** アプリ内に同じ画面があるページ（app/ 配下に実ファイルがあるものだけ） */
export const IN_APP_PAGE_ROUTES = ["/terms", "/privacy", "/support", "/deletion"] as const;
export type InAppPageRoute = (typeof IN_APP_PAGE_ROUTES)[number];

/**
 * URL がアプリ自身のページで、アプリ内に同じ画面があれば、そのルートを返す。無ければ null。
 * "/terms" のような相対パスも受け付ける。クエリ・ハッシュ・末尾の / は無視する。
 */
export function resolveInAppPageRoute(url: string): InAppPageRoute | null {
  if (typeof url !== "string" || !url) return null;
  let pathname: string;
  if (url.startsWith("/")) {
    pathname = url.split(/[?#]/)[0];
  } else {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (parsed.origin !== APP_ORIGIN) return null;
    pathname = parsed.pathname;
  }
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return (IN_APP_PAGE_ROUTES as readonly string[]).includes(normalized)
    ? (normalized as InAppPageRoute)
    : null;
}

/** ネイティブでアプリ内の画面があればそこへ、無ければ（または Web なら）URL を開く。 */
export function openAppPage(url: string): void {
  const route = Platform.OS === "web" ? null : resolveInAppPageRoute(url);
  if (route) {
    navigate.toAppPage(route);
    return;
  }
  void Linking.openURL(url).catch(() => {});
}
