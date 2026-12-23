// person-link: canonical — X のプロフィールの URL はこのファイルの中だけで組む。
// 人の表示（アイコン・名前・@ID・フォロワー数）と、押すとその人の X へ直接飛ぶリンクの決まった作り方。
// 正本: web-ios-android templates/person-chip/person-link.mjs（docs/ai-rules/25_PERSON_DISPLAY.md・lint CHECK 44）。
// りんく 2026-12-23「人を出すところは全部、アイコン・アカウント名・@ID・フォロワー数をセットで出す。押すと、その人のアカウントに直接飛べるようにする」。
// ★このアプリは Expo（React Native）。Linking に https://x.com/<名前> を渡せば、X アプリが入っていれば X アプリが開く。
//   Capacitor の殻ではないので、shell は常に 'web' で使う（Android の twitter:// への切り替えは要らない）。

export type XLinkShell = "web" | "capacitor-ios" | "capacitor-android";

/** X のユーザー名として正しい形（英数字と _、1〜15文字）。先頭の @ は外して見る。 */
export function normalizeXUsername(raw: unknown): string | null {
  const s = String(raw ?? "").trim().replace(/^@+/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
}

/** その人の X のプロフィールへのリンク先。名前が正しくなければ null（リンクにしない）。 */
export function xProfileHref(rawUsername: unknown, shell: XLinkShell = "web"): string | null {
  const u = normalizeXUsername(rawUsername);
  if (!u) return null;
  if (shell === "capacitor-android") return `twitter://user?screen_name=${encodeURIComponent(u)}`;
  return `https://x.com/${encodeURIComponent(u)}`;
}

/** フォロワー数の見せ方。数が分からないときは null（「0人」「—」と出さない）。 */
export function formatFollowers(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  if (n >= 10000) {
    const man = Math.floor(n / 1000) / 10;
    return `フォロワー ${man.toLocaleString("ja-JP")}万人`;
  }
  return `フォロワー ${Math.floor(n).toLocaleString("ja-JP")}人`;
}
