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

// ---------------------------------------------------------------------------
// 人を押したときの行き先（2026-12-23 11:07 りんく「押すと、その人の kimito.link のプロフィールページを開く。
// X などへは、そのページから飛ぶ。いきなり X へは飛ばさない」）。
// ---------------------------------------------------------------------------

/** kimito.link の公開プロフィール（https://kimito.link/<名前>/）。名前が正しくなければ null。 */
export function kimitoProfileHref(rawUsername: unknown): string | null {
  const u = normalizeXUsername(rawUsername);
  return u ? `https://kimito.link/${encodeURIComponent(u)}/` : null;
}

export type PersonTarget =
  | { kind: "kimito"; href: string }
  | { kind: "in-app"; path: string; slug: string }
  | { kind: "none" };

/**
 * 人を押したときにどこへ行くか。
 * 1. kimito.link の公開ページがある（サーバーが確かめた URL がある）→ そこ
 * 2. 無ければアプリの中のプロフィール（すれ違ひ通信では /u/<shareSlug>）
 * 3. どちらも無い・ゲスト・退会 → 押せない
 * ★X へは直接行かない。
 */
export function personTarget(input: {
  kimitoProfileUrl?: string | null;
  shareSlug?: string | null;
  unavailable?: boolean;
}): PersonTarget {
  if (input.unavailable) return { kind: "none" };
  const k = input.kimitoProfileUrl;
  if (typeof k === "string" && /^https:\/\/kimito\.link\/[A-Za-z0-9_]{1,15}\/$/.test(k)) {
    return { kind: "kimito", href: k };
  }
  const slug = input.shareSlug;
  if (typeof slug === "string" && /^[A-Za-z0-9]{1,16}$/.test(slug)) {
    return { kind: "in-app", path: `/u/${slug}`, slug };
  }
  return { kind: "none" };
}
