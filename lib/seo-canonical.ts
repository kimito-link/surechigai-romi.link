/**
 * 検索用のページ名・代表URL（Web だけ）。React Native を import しない純粋関数（テストから直接読む）。
 * 使う側: components/brand/web-document-head.tsx
 */
import { appUrl } from "@/lib/site-urls";

/**
 * 検索結果に出るページ名（自分の <Head> を持たない画面だけ）。
 * 規約・サポート・プレミアム等は各画面の <Head> が書く（後から書いた方が勝つ）。
 */
export const PAGE_TITLES: Readonly<Record<string, string>> = {
  "/": "君斗りんくのすれ違ひ通信｜現在地でつながる、すれ違ひ通信アプリ",
  "/zukan": "みんなの県（都道府県の旅人をさがす）｜君斗りんくのすれ違ひ通信",
  "/install-instructions": "ホーム画面に追加する方法（iPhone・Android・パソコン）｜君斗りんくのすれ違ひ通信",
  "/special-thanks": "スペシャルサンクス｜君斗りんくのすれ違ひ通信",
};

/**
 * 代表URL（canonical / og:url）を今のパスから作る。
 * ★2026-12-05: 以前は app/+html.tsx が全ページに canonical=「/」を焼いていたため、
 *   /support・/privacy などサイトマップに載せたページが全部「トップの複製」と宣言され、検索に載らなかった。
 * クエリ・ハッシュは付けない。末尾の / はトップ以外では外す。
 */
export function canonicalUrlFor(pathname: string | null | undefined): string | null {
  const p = (pathname || "/").split(/[?#]/)[0] || "/";
  if (/[[\]+]/.test(p)) return null; // [id] や +not-found（書き出し時だけの名前）には付けない
  const clean = p !== "/" && p.endsWith("/") ? p.slice(0, -1) : p;
  return appUrl(clean);
}
