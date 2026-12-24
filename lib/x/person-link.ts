// person-link: canonical — X のプロフィールの URL はこのファイルの中だけで組む。
// 人の表示（アイコン・名前・@ID・フォロワー数）と、押した先（すれ違ひの人のページ → kimito.link → X）の決まった作り方。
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

/**
 * kimito.link のその人のプロフィール（https://kimito.link/x-user/<名前>/）。
 * 公開ページがある人はそこへ回り、無い人は kimito.link の中のプロフィールが出る（ページの有無を聞かなくてよい）。
 */
export function kimitoPersonHref(rawUsername: unknown): string | null {
  const u = normalizeXUsername(rawUsername);
  return u ? `https://kimito.link/x-user/${encodeURIComponent(u.toLowerCase())}/` : null;
}

const KIMITO_PUBLIC_RE = /^https:\/\/kimito\.link\/[A-Za-z0-9_]{1,15}\/$/;

/**
 * 足あとのページ（すれ違ひの人のページ）に置く「kimito.link のプロフィール」の行き先。
 * 公開ページが確かめられていればそこ、無ければ /x-user/。@ID が分からなければ null。
 */
export function kimitoProfileButtonHref(input: {
  kimitoProfileUrl?: string | null;
  handle?: string | null;
}): string | null {
  const k = input.kimitoProfileUrl;
  if (typeof k === "string" && KIMITO_PUBLIC_RE.test(k)) return k;
  return kimitoPersonHref(input.handle);
}

export type PersonTarget =
  | { kind: "kimito"; href: string }
  | { kind: "in-app"; path: string; slug: string }
  | { kind: "none" };

/**
 * 人を押したときにどこへ行くか（2026-12-24 りんく「全部その固有のプロフィールページを用意しておいて、
 * その後に、そこから kimito.link に飛べるように」「kimito.link シリーズで統一」）。
 * 1. すれ違ひの人のページ（足あとのページ /u/<shareSlug>）→ そこ。kimito.link へはそのページから
 * 2. 無ければ kimito.link のプロフィール（公開ページ、無ければ /x-user/<名前>/）
 * 3. どちらも無い・ゲスト・退会 → 押せない
 * ★X へは直接行かない。
 */
export function personTarget(input: {
  kimitoProfileUrl?: string | null;
  shareSlug?: string | null;
  handle?: string | null;
  unavailable?: boolean;
}): PersonTarget {
  if (input.unavailable) return { kind: "none" };
  const slug = input.shareSlug;
  if (typeof slug === "string" && /^[A-Za-z0-9]{1,16}$/.test(slug)) {
    return { kind: "in-app", path: `/u/${slug}`, slug };
  }
  const k = kimitoProfileButtonHref(input);
  if (k) return { kind: "kimito", href: k };
  return { kind: "none" };
}
