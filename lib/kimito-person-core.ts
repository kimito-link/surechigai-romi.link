/**
 * ★正本: kimito-link/kimitolink-linktree の shared/kimito-hub/kimito-person-core.ts
 *   姉妹サービス側のこのファイルは自動同期で上書きされる。直接編集せず、正本を直すこと
 *   （本家 main にマージされると、各姉妹リポに同期 PR が自動で立つ）。
 *
 * 役目: 人の表示（アイコン・名前・@ID・フォロワー数）の「決まり」だけを持つ（純関数・依存なし）。
 *   - @ID の正しい形、kimito.link のプロフィールの行き先、フォロワー数の見せ方、見本（デモ）の人。
 *   - 札の見た目・押した先の画面・X の URL は各アプリが持つ。
 *     ★X の URL はここで組まない（各アプリの person-link の正本（canonical の印のファイル）1つだけで組む決まり。
 *       キット web-ios-android の check-person-display.mjs が見張る）。
 *   素の JS 版は kimito-person-core.js（同じ決まり。kimito-person-core.test.ts が両方を同じ表で見張る）。
 *
 * ★なぜ要るか（2026-12-24 りんく「機能ごとに統一」、12-27 りんく決定）:
 *   キットの金型（templates/person-chip/person-link.mjs）を各アプリが手で写していて、ずれていた。
 *   同じ「フォロワー数」でも kimito.link は「12,345人」、すれ違ひ・エクソソーム・Voice は「1.2万人」と出ていた。
 *   12-27 りんくが「1万以上は 1.2万人」にそろえると決めた。
 *
 * ★決まり（りんくの人の表示ルール 2026-12-23・24。キット docs/ai-rules/25_PERSON_DISPLAY.md と同じ）:
 *   - 人を押すと、まずそのサービスの人のページ、そこから kimito.link のプロフィール、そこから X。
 *   - kimito.link のプロフィールは /x-user/<小文字の名前>/（公開ページがある人はそこへ回る。ページの有無を聞かなくてよい）。
 *   - フォロワー数が取れていないときは「フォロワー未取得」。0人・「—」・作った数を出さない。
 *   - 見本はゆっくり3人だけ。【デモ】を付け、本物の人数や順位に混ぜない。
 */

export const KIMITO_LINK_ORIGIN = "https://kimito.link";

/** X のユーザー名として正しい形（英数字と _、1〜15文字）なら先頭の @ を外して返す。違えば null。 */
export function normalizeXUsername(raw: unknown): string | null {
  const s = String(raw ?? "").trim().replace(/^@+/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
}

/** その人の kimito.link の公開ページ（https://kimito.link/<小文字の名前>/）。名前が正しくなければ null。 */
export function kimitoProfileHref(raw: unknown): string | null {
  const u = normalizeXUsername(raw);
  return u ? `${KIMITO_LINK_ORIGIN}/${encodeURIComponent(u.toLowerCase())}/` : null;
}

/**
 * その人の kimito.link のプロフィール（https://kimito.link/x-user/<小文字の名前>/）。名前が正しくなければ null。
 * 公開ページがある人はそこへ回り、無い人は kimito.link の中のプロフィールが出る。サービスの人のページに置く
 * 「kimito.link のプロフィール」はこれ。
 */
export function kimitoPersonHref(raw: unknown): string | null {
  const u = normalizeXUsername(raw);
  return u ? `${KIMITO_LINK_ORIGIN}/x-user/${encodeURIComponent(u.toLowerCase())}/` : null;
}

export const FOLLOWERS_UNKNOWN = "フォロワー未取得";

/**
 * フォロワー数の数字の部分だけ。1万以上は「1.2万」（小数1桁、切り捨て）、未満は「1,234」。
 * 丸い札（太字の数字 → 右に「フォロワー」）の数字に使う。数が正しいか（null・負でないか）は呼ぶ側で確かめる。
 * ★12-27 りんく決定「1万以上は 1.2万人」を、札の形でも同じにするためのもの（札では「1.2万 フォロワー」と読める）。
 */
export function formatFollowersCount(n: number): string {
  if (n >= 10000) return `${(Math.floor(n / 1000) / 10).toLocaleString("ja-JP")}万`;
  return Math.floor(n).toLocaleString("ja-JP");
}

/**
 * フォロワー数の見せ方。1万以上は「フォロワー 1.2万人」（小数1桁、切り捨て）、未満は「フォロワー 1,234人」。
 * 取れていない（null・負・数でない）ときは「フォロワー未取得」。
 * ★0 を「未取得」とみなすかはアプリが決める（動員は DB が取れなかった人にも 0 を入れるので、呼ぶ前に null にする）。
 */
export function formatFollowers(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return FOLLOWERS_UNKNOWN;
  return `フォロワー ${formatFollowersCount(n)}人`;
}

export const DEMO_BADGE = "【デモ】";

export type KimitoDemoPerson = {
  readonly key: "rinku" | "konta" | "tanunee";
  readonly name: string;
  readonly username: string;
  readonly hasKimitoPage: boolean;
};

/**
 * 見本（デモ）に出してよい人。ゆっくり3人だけ（X に実在し、kimito.link のページもある。2026-12-23 確認）。
 * 存在しない人・架空の @ID は出さない。フォロワー数は書かない（作った数を出さない）。
 */
export const DEMO_PEOPLE: readonly KimitoDemoPerson[] = Object.freeze([
  Object.freeze({ key: "rinku", name: "ゆっくりりんく", username: "yukkurilink", hasKimitoPage: true } as const),
  Object.freeze({ key: "konta", name: "ゆっくりこん太", username: "yukkurikonta", hasKimitoPage: true } as const),
  Object.freeze({ key: "tanunee", name: "ゆっくりたぬ姉", username: "yukkuritanunee", hasKimitoPage: true } as const),
]);

/** 見本に出してよい @ID か（ゆっくり3人のどれか）。 */
export function isDemoUsername(raw: unknown): boolean {
  const u = normalizeXUsername(raw);
  return !!u && DEMO_PEOPLE.some((p) => p.username === u.toLowerCase());
}

/** 本人にだけ出す「kimito.link でページを作る」の行き先（作る画面へ行くだけ。ページは作らない・公開しない）。 */
export const KIMITO_CREATE_PAGE_HREF = `${KIMITO_LINK_ORIGIN}/dashboard/`;
export const KIMITO_CREATE_PAGE_LABEL = "kimito.link でページを作る";
