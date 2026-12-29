/**
 * ログイン後の戻り先を、URL の `redirect_url` から決める（Issue #289）。副作用なしの純関数。
 *
 * ★なぜ要るか: `SurechigaiClerkProvider` の `signInForceRedirectUrl="/"` は Clerk の優先順位で
 *   `redirect_url` より強い（force ＞ redirect_url ＞ fallback。@clerk/shared の RedirectUrls）。
 *   そのため当日ページ（/e/番号）や /u/ からログインしても、必ず `/` に着地していた。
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

export function resolvePostAuthPath(
  raw: string | string[] | null | undefined,
  defaultPath: string,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return defaultPath;
  const path = value.trim();
  if (!path.startsWith("/")) return defaultPath;
  // プロトコル相対（//host）と、ブラウザが / と同じに扱う \ を使った //host の言い換えを弾く。
  if (path.startsWith("//") || path.startsWith("/\\")) return defaultPath;
  // 制御文字（改行・タブなど）を含むものは使わない。
  if (/[\u0000-\u001f\u007f]/.test(path)) return defaultPath;
  const pathname = path.split(/[?#]/, 1)[0].toLowerCase();
  if (
    AUTH_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return defaultPath;
  }
  return path;
}
