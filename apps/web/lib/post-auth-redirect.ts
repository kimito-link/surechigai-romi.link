/**
 * ログイン後の戻り先を、URL の `redirect_url` から決める（Issue #289）。副作用なしの純関数。
 *
 * ★なぜ要るか: `SurechigaiClerkProvider` の `signInForceRedirectUrl="/"` は Clerk の優先順位で
 *   `redirect_url` より強い（force ＞ redirect_url ＞ fallback。@clerk/shared の RedirectUrls）。
 *   そのため当日ページ（/e/番号）や /u/ からログインしても、毎回 `/` に着地していた。
 *   Provider（＝共有 Clerk の挙動の土台）は変えず、/sign-in の `<SignIn>` にだけ
 *   「この人が戻るべき場所」を force として渡す（props の force は Provider の force より優先される）。
 *
 * ★同じオリジンのパスだけ通す: `<SignIn>` の force は Clerk の allowedRedirectOrigins の
 *   検査を通るが、ここでさらに「/ で始まるパス」に絞る。`//evil.example`・`/\evil`・
 *   `https://…`・`javascript:` は着地先（/）に落とす。/sign-in・/sign-up へ戻すとログイン画面に
 *   戻ってくるだけなので、これも着地先に落とす。
 *
 * ★依存ゼロにしてある理由: ルートの vitest（__tests__/）から相対 import で直接テストするため。
 */
const AUTH_PATH_PREFIXES = ["/sign-in", "/sign-up"];

/** サーバー（オリジンが分からない所）で URL として読むときの仮のオリジン。外へは出さない。 */
const PARSE_BASE_ORIGIN = "https://post-auth.invalid";

export function resolvePostAuthPath(
  raw: string | string[] | null | undefined,
  defaultPath: string,
  origin: string = PARSE_BASE_ORIGIN,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return defaultPath;
  const path = value.trim();
  if (!path.startsWith("/")) return defaultPath;
  // プロトコル相対（//host）と、ブラウザが / と同じに扱う \ を使った //host の言い換えを弾く。
  if (path.startsWith("//") || path.startsWith("/\\")) return defaultPath;
  // 制御文字（改行・タブなど）を含むものは使わない（URL の読み取りで消されて //host に化けるため）。
  if (/[\u0000-\u001f\u007f]/.test(path)) return defaultPath;

  // ★URL として読み、オリジンが同じときだけ、パス・検索・ハッシュから組み立て直す。
  //   上の文字の検査をすり抜ける書き方があっても、ほかのオリジンになったものはここで落ちる。
  let url: URL;
  try {
    url = new URL(path, origin);
  } catch {
    return defaultPath;
  }
  if (url.origin !== new URL(origin).origin) return defaultPath;
  const rebuilt = `${url.pathname}${url.search}${url.hash}`;
  if (!rebuilt.startsWith("/") || rebuilt.startsWith("//")) return defaultPath;

  const pathname = url.pathname.toLowerCase();
  if (
    AUTH_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return defaultPath;
  }
  return rebuilt;
}

/**
 * ブラウザで移動するとき用: 戻り先を、いまのオリジンから始まる URL にして返す。
 * 同じオリジンでなければ（起きない作りだが）着地先を返す。
 */
export function resolvePostAuthUrl(
  raw: string | null | undefined,
  defaultPath: string,
  currentOrigin: string,
): string {
  const path = resolvePostAuthPath(raw, defaultPath, currentOrigin);
  const url = new URL(path, currentOrigin);
  if (url.origin !== currentOrigin) return new URL(defaultPath, currentOrigin).href;
  return `${currentOrigin}${url.pathname}${url.search}${url.hash}`;
}
