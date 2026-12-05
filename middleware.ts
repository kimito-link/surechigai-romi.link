/**
 * OGP クローラーだけ /u/<slug> と /s/<id> をメタHTMLへ内部 fetch する。
 * /u の人間はそのまま Expo SPA。/s の人間はアプリトップへ戻す。
 *
 * 旧 Response.rewrite キャストは Edge で MIDDLEWARE_INVOCATION_FAILED になるため fetch で代用。
 */

const BOT_UA =
  /bot|crawl|spider|slurp|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegram|embedly|pinterest|vkshare|line-poker|meta-externalagent|redditbot|skypeuripreview/i;

export const config = {
  // ★Edge ランタイムは非推奨（Vercel のビルド警告）。Node.js ランタイムを明示する。
  //   OGP クローラー向けの内部 fetch だけの処理で、Edge 固有の機能は使っていない。
  runtime: "nodejs",
  matcher: ["/u/:slug", "/s/:id"],
};

/** funnel.track を同じオリジンへ投げる（個人IDは送らない）。 */
async function trackShareView(
  url: URL,
  step: "share_view" | "share_view_u" = "share_view",
  timeoutMs = 800,
): Promise<void> {
  try {
    await fetch(new URL("/api/trpc/funnel.track", url).toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ json: { step } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    // 計測は best-effort
  }
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const ua = request.headers.get("user-agent") ?? "";
  const isBot = BOT_UA.test(ua);

  const shareCard = url.pathname.match(/^\/s\/([A-Za-z0-9]{1,16})$/);
  if (shareCard) {
    if (!isBot) {
      // 課金ファネル: シェアカードを人間が開いた。待つのは最大 800ms で、失敗しても遷移は止めない
      await trackShareView(url);
      // Response.redirect のヘッダは immutable なので、自前で組む。
      // ボット向けHTMLを人間に配らない。リダイレクト自体はキャッシュしない。
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL("/", url).toString(),
          "Cache-Control": "private, no-store",
          Vary: "User-Agent",
        },
      });
    }
    url.pathname = `/api/s/${shareCard[1]}`;
    return fetch(url.toString(), {
      headers: request.headers,
      method: request.method,
    });
  }

  const userPage = url.pathname.match(/^\/u\/([A-Za-z0-9]{1,16})$/);
  if (!userPage) return;

  if (!isBot) {
    // 課金ファネル: 公開ページを人間が開いた（2026-12-05）。年間ふり返りのシェア先はここ。
    // ページ表示を遅らせないよう待つのは最大 300ms
    await trackShareView(url, "share_view_u", 300);
    return;
  }

  url.pathname = `/api/u/${userPage[1]}`;
  return fetch(url.toString(), {
    headers: request.headers,
    method: request.method,
  });
}
