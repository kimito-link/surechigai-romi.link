/**
 * 検索用のページ名・代表URL（Web だけ）。React Native を import しない純粋関数（テストから直接読む）。
 * 使う側: components/brand/web-document-head.tsx
 */
import { appUrl } from "@/lib/site-urls";

/**
 * 書き出し HTML の <title>（JS なしで見えるページ名）。
 * Expo SDK 58 から画面の <Head> は書き出した HTML に入らない（app/+html.tsx の注）。
 * 規約・プライバシーもここに書く。無いパスはアプリ名だけになり、直リンクが別ページと分からない。
 */
export const PAGE_TITLES: Readonly<Record<string, string>> = {
  "/": "君斗りんくのすれ違ひ通信｜現在地でつながる、すれ違ひ通信アプリ",
  "/zukan": "みんなの県（都道府県の旅人をさがす）｜君斗りんくのすれ違ひ通信",
  "/install-instructions": "ホーム画面に追加する方法（iPhone・Android・パソコン）｜君斗りんくのすれ違ひ通信",
  "/special-thanks": "スペシャルサンクス｜君斗りんくのすれ違ひ通信",
  "/terms": "利用規約｜君斗りんくのすれ違ひ通信",
  "/privacy": "プライバシーポリシー｜君斗りんくのすれ違ひ通信",
  "/support": "サポート｜君斗りんくのすれ違ひ通信",
  "/deletion": "データ削除について｜君斗りんくのすれ違ひ通信",
  "/premium": "プレミアム｜君斗りんくのすれ違ひ通信",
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
