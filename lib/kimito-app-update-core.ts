/**
 * ★正本: kimito-link/kimitolink-linktree の shared/kimito-hub/kimito-app-update-core.ts
 *   姉妹サービス側のこのファイルは自動同期で上書きされる。直接編集せず、正本を直すこと
 *   （本家 main にマージされると、各姉妹リポに同期 PR が自動で立つ）。
 *
 * 役目: アプリの更新の案内を「出さない／ふつうの案内／更新必須」のどれにするかを決める（純関数・依存なし）。
 *   画面（右上のアイコンと赤い印、更新必須の全画面）・ストアへの問い合わせ・「あとで」の保存は各アプリが持つ。
 *   ここは「版をどう比べるか」と「どれを出すか」の決まりだけ。
 *   素の JS 版は kimito-app-update-core.js（同じ決まり。kimito-app-update-core.test.ts が両方を同じ表で見張る）。
 *
 * ★なぜ要るか（2026-12-24 りんく「機能ごとに統一」）:
 *   2026-12-22 の共通ルール（古い版の人に更新を案内する）を5アプリが別々に作り、版の比べ方と
 *   「必須」の決め方がアプリごとに少しずつ違っていた。例えば、最低限の版をストアの公開版より上に
 *   書き間違えると、動員・すれ違ひ・エクソソーム・本家では「更新しても消えない必須の画面」になりえた。
 *
 * ★決まり（りんくの共通ルール 2026-12-22。キット web-ios-android の docs/ai-rules/22_APP_UPDATE_PROMPT.md と同じ）:
 *   1. ストアで入手できる新しい版があるときだけ出す（審査中の版では出さない＝ストアの公開版で比べる）。
 *   2. 更新必須は「いまの版が最低限の版より古い」かつ「ストアにその最低限の版以上がある」ときだけ。
 *      ストアに無い版を必須にすると、押しても更新できない画面になるため。
 *   3. ふつうの案内は「あとで」で閉じられる。閉じた版では出さない（必須は閉じられない）。
 *   4. 版が分からない・比べられないときは出さない（アプリはふつうに使える）。
 */

export type KimitoUpdateKind = "none" | "optional" | "required";

/** 版の形（"1.2.3" など数字と点だけ）か */
export function isKimitoVersion(v: unknown): v is string {
  return typeof v === "string" && /^\d+(\.\d+)*$/.test(v.trim());
}

/**
 * "1.0.10" と "1.0.9" を数字で比べる。a が新しければ 1、同じなら 0、古ければ -1。
 * 足りない桁は 0 とみなす（"1.0" と "1.0.0" は同じ）。数字でない桁も 0。
 */
export function compareKimitoVersions(a: string, b: string): number {
  const pa = String(a ?? "").trim().split(".");
  const pb = String(b ?? "").trim().split(".");
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const da = Number.parseInt(pa[i] ?? "", 10) || 0;
    const db = Number.parseInt(pb[i] ?? "", 10) || 0;
    if (da !== db) return da < db ? -1 : 1;
  }
  return 0;
}

export type KimitoUpdateInput = {
  /**
   * いま動いている版。版を読めない古いアプリでは「この版以下なのは確か」という上限
   * （本家・エクソソームの legacyMaxVersion）を渡す。
   */
  currentVersion: string | null | undefined;
  /** ストアで入手できる版。分からなければ null（Android の Play アプリ内更新は版名を返さない）。 */
  storeVersion?: string | null;
  /**
   * storeVersion が分からないとき、ストア（アプリ内更新の部品）が「新しい版あり」と答えたか。
   * storeVersion が分かるときは使わない（版を比べる方を信じる）。
   */
  storeHasNewer?: boolean;
  /** 最低限の版（これより古いと更新必須）。無ければ null。 */
  minimumVersion?: string | null;
  /** この版の案内を「あとで」で閉じたか（閉じたかどうかの覚え方は各アプリが決める）。 */
  dismissed?: boolean;
};

/** 案内を出すかと、その種類を決める。どんな入力でも例外を出さない（決まり4）。 */
export function decideKimitoUpdate(p: KimitoUpdateInput): KimitoUpdateKind {
  const current = isKimitoVersion(p.currentVersion) ? p.currentVersion.trim() : null;
  if (!current) return "none";
  const store = isKimitoVersion(p.storeVersion) ? p.storeVersion.trim() : null;
  const newer = store ? compareKimitoVersions(store, current) > 0 : p.storeHasNewer === true;
  if (!newer) return "none";
  const minimum = isKimitoVersion(p.minimumVersion) ? p.minimumVersion.trim() : null;
  const required =
    minimum !== null &&
    compareKimitoVersions(current, minimum) < 0 &&
    // ストアの版が分からないとき（Play アプリ内更新）は、部品が「新しい版あり」と答えたことを信じる
    (store === null || compareKimitoVersions(store, minimum) >= 0);
  if (required) return "required";
  return p.dismissed ? "none" : "optional";
}
