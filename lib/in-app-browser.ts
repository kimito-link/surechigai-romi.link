/**
 * ★正本: kimito-link/kimitolink-linktree の shared/kimito-hub/in-app-browser.ts
 *   姉妹サービス側のこのファイルは自動同期で上書きされる。直接編集せず、正本を直すこと
 *   （本家 main にマージされると、各姉妹リポに同期 PR が自動で立つ）。
 *   部品の地図: shared/kimito-hub/parts-map.json の `in-app-browser-notice`。
 *
 * アプリ内ブラウザ（X / LINE / Instagram / Facebook の中のブラウザ）かどうかの判定と、
 * 「ふだんのブラウザへ出る方法」を決める純関数だけを置く（DOM・React・Clerk を import しない）。
 * 案内の画面は各リポが自分の技術で持つ:
 *   - 本家（Next.js）: components/InAppBrowserNotice.tsx
 *   - すれ違ひ・動員（Expo）: components/auth/in-app-browser-notice.tsx
 *   - エクソソーム・Voice（素の JS）: shared/kimito-hub/in-app-browser-notice.js（判定も中に写してある）
 *
 * ★なぜ要るか（実測で確認済み）: X の OAuth は authorize=twitter.com / セッション=x.com と
 *   ドメインが分かれ、アプリ内ブラウザは Cookie が分離されるため「X にログインしてください」の
 *   ループから抜けられない。アプリ側のコードでは直せず、ふだんのブラウザで開き直すのが唯一の回避策。
 *   手作業（右上メニュー→ブラウザで開く）は IT に慣れていない人には実質できないので、ここで手段を決める。
 *
 * ★2026-12-24 統一: これまで本家・すれ違ひ・動員が同じ中身を手で写していて、
 *   動員だけ「# 以降（hash）を落とさない」直し（動員 #224、12-11）が入っていた。
 *   その直しを正本に取り込み、全リポで同じ中身にした。
 *
 * ★見張り: lib/util/in-app-browser.test.ts（判定）と shared/kimito-hub/in-app-browser-notice.test.ts（素の JS 版とのずれ）
 */

export type MobileOs = "ios" | "android" | "other";

/** 脱出方法。OS の制約で実現できる手段が違う。 */
export type EscapeStrategy =
  | "android-intent" // Android: intent:// で Chrome を直接起動できる（最良＝ほぼワンタップ）
  | "copy-link"; // iOS など: OS 制約で直接起動できない。URL コピー＋手順圧縮が現実解

/** X / LINE / Instagram / Facebook などのアプリ内ブラウザ(WebView)か。 */
export function isInAppBrowser(ua: string): boolean {
  // 既存挙動を踏襲（Line / Instagram / FBAN / FBAV / Twitter）。大小無視。
  return /\b(Line|Instagram|FBAN|FBAV|Twitter)\b/i.test(ua || "");
}

/** UA からモバイル OS を判定。 */
export function detectMobileOs(ua: string): MobileOs {
  const s = ua || "";
  // iPadOS 13+ は Macintosh を名乗ることがあるため、タッチ判定は呼び出し側で補う想定。
  if (/iPhone|iPad|iPod/i.test(s)) return "ios";
  if (/Android/i.test(s)) return "android";
  return "other";
}

/** その環境で取れる最善の脱出手段を返す。 */
export function escapeStrategyFor(ua: string): EscapeStrategy {
  return detectMobileOs(ua) === "android" ? "android-intent" : "copy-link";
}

/**
 * Android Chrome を直接開く intent:// URL を組み立てる（http/https 限定）。
 *
 * 形式: intent://<host><path>#Intent;scheme=https;package=com.android.chrome;
 *        S.browser_fallback_url=<元URL>;end
 * Chrome が無い/失敗した場合は browser_fallback_url で元の https URL に落ちる（後退しない）。
 *
 * @param targetUrl 開きたい https URL（通常は現在のサインインページ）
 * @returns intent URL。targetUrl が http/https でなければ null（不正な scheme は組み立てない）。
 */
export function buildAndroidChromeIntentUrl(targetUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

  // # 以降（hash）も入れる（動員 #224）。Android は最後の "#Intent;" より前をそのまま URL にするので、
  // "intent://host/path#comments#Intent;…" で Chrome は https://host/path#comments を開く。
  const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
  const fallback = encodeURIComponent(parsed.toString());
  return (
    `intent://${hostAndPath}#Intent;scheme=${parsed.protocol.replace(":", "")};` +
    `package=com.android.chrome;S.browser_fallback_url=${fallback};end`
  );
}
