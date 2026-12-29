/**
 * ログインで使えるプロバイダの「単一の真実」。
 * kimitolink-linktree/lib/auth-providers.ts を Expo 向けに移植。
 */

/**
 * Apple でのログインを出すか。既定は有効。
 *
 * Clerk インスタンス(clerk.kimito.link)側で oauth_apple は既に enabled で、
 * Web の <SignIn /> は Apple/Google/X の3ボタンを実際に描画している
 * （2026-07-31 に本番DOMで確認）。フラグ未設定を「無効」と扱っていたため、
 * 実態は Apple が使えるのに文言だけ「X だけで安全ログイン」と案内していた。
 *
 * App Store Guideline 4.8 への回答でもあるため、明示的に切りたいときだけ
 * EXPO_PUBLIC_SIWA_ENABLED=false を指定する。
 */
export function isAppleLoginEnabled(): boolean {
  return process.env.EXPO_PUBLIC_SIWA_ENABLED !== "false";
}

/**
 * ログイン画面の見出し。方法の名前は並べない（2026-12-28 iPhone: 「X か Apple で」と書いた下に
 * 「kimito.link で続ける」もあり、見出しとボタンが食い違っていた）。方法はすぐ下のボタンが示す。
 */
export function authProvidersHeadline(variant: "sign-in" | "sign-up"): string {
  return variant === "sign-in" ? "安全ログイン・パスワード不要" : "無料ではじめる・パスワード不要";
}
