/**
 * Web タブタイトル / ファビコン — ゆっくりりんく（pnpm brand:icons）
 */
import type { ReactElement } from "react";
import Head from "expo-router/head";
import { usePathname } from "expo-router";
import { Platform } from "react-native";
import { APP_ORIGIN } from "@/lib/site-urls";
import appConfig from "@/app.config.json";
import { canonicalUrlFor, PAGE_TITLES } from "@/lib/seo-canonical";

/** ブラウザタブ・iOS ホーム画面追加の正式名称 */
export const PWA_APP_NAME = "君斗りんくのすれ違ひ通信";
/** ヘッダー等の短い表示用 */
export const DOCUMENT_TITLE = "君斗りんくのすれ違ひ通信";

const FAVICON_VERSION =
  typeof process !== "undefined" && process.env.EXPO_PUBLIC_BUILD_SHA
    ? process.env.EXPO_PUBLIC_BUILD_SHA.slice(0, 12)
    : "dev";

const TAB_ICON = `/favicon-48.png?v=${FAVICON_VERSION}`;
const APPLE_TOUCH_ICON = `/pwa-icon-180.png?v=${FAVICON_VERSION}`;
const MANIFEST_HREF = `/manifest.json?v=${FAVICON_VERSION}`;

/**
 * そのパスの <head> に出すページ名・代表URL・アイコン（Web だけ）。
 *
 * ★2026-12-21（Expo SDK 58 へ更新）: expo-router 58 から、画面の <Head>（react-helmet-async）は
 *   書き出した HTML に入らなくなった（JS が動いた後だけ付く）。Expo 54 では書き出し時に
 *   data-rh="true" 付きで HTML に焼かれていたので、JS を読まない検索や X のカード取得も
 *   ページ名・canonical・og:url・manifest を HTML から読めていた（main と書き出しを見比べて実測）。
 *   同じ中身を、WebDocumentHead（ブラウザ）と app/+html.tsx（書き出し時。route の pathname を受け取る）の
 *   両方がここから作る。書き出し時は data-rh="true" を付けるので、ブラウザでは Helmet が
 *   自分の物として置き換える（Expo 54 と同じ形。二重にならない）。
 *   __tests__/html-root-server-document.test.ts が配線を止める。
 */
export function webDocumentHeadElements(
  pathname: string | null | undefined,
  options: { staticExport?: boolean } = {},
): ReactElement[] {
  const canonical = canonicalUrlFor(pathname);
  const pageTitle = PAGE_TITLES[canonical ? canonical.slice(APP_ORIGIN.length) || "/" : ""] ?? PWA_APP_NAME;
  const rh = options.staticExport ? { "data-rh": "true" } : {};

  const tags: (ReactElement | null)[] = [
    <title key="title" {...rh}>{pageTitle}</title>,
    canonical ? <link key="canonical" rel="canonical" href={canonical} {...rh} /> : null,
    canonical ? <meta key="og:url" property="og:url" content={canonical} {...rh} /> : null,
    // アプリで同じ画面を開くための印（App Links）。Smart App Banner は app/+html.tsx の1つだけにする（2つ並べない）
    canonical ? <meta key="al:ios:url" property="al:ios:url" content={canonical} {...rh} /> : null,
    canonical ? <meta key="al:android:url" property="al:android:url" content={canonical} {...rh} /> : null,
    <meta key="al:ios:app_store_id" property="al:ios:app_store_id" content={appConfig.stores.ascAppId} {...rh} />,
    <meta key="al:ios:app_name" property="al:ios:app_name" content={PWA_APP_NAME} {...rh} />,
    <meta key="al:android:package" property="al:android:package" content={appConfig.stores.playPackageName} {...rh} />,
    <meta key="al:android:app_name" property="al:android:app_name" content={PWA_APP_NAME} {...rh} />,
    <meta key="application-name" name="application-name" content={PWA_APP_NAME} {...rh} />,
    <meta key="apple-mobile-web-app-title" name="apple-mobile-web-app-title" content={PWA_APP_NAME} {...rh} />,
    <meta key="apple-mobile-web-app-capable" name="apple-mobile-web-app-capable" content="yes" {...rh} />,
    <meta key="apple-mobile-web-app-status-bar-style" name="apple-mobile-web-app-status-bar-style" content="default" {...rh} />,
    <link key="manifest" rel="manifest" href={MANIFEST_HREF} {...rh} />,
    <link key="icon" rel="icon" href={TAB_ICON} type="image/png" sizes="48x48" {...rh} />,
    <link key="shortcut-icon" rel="shortcut icon" href={TAB_ICON} type="image/png" {...rh} />,
    <link key="apple-touch-icon" rel="apple-touch-icon" sizes="180x180" href={APPLE_TOUCH_ICON} {...rh} />,
  ];
  return tags.filter((t): t is ReactElement => t !== null);
}

export function WebDocumentHead() {
  const pathname = usePathname();
  if (Platform.OS !== "web") return null;

  return <Head>{webDocumentHeadElements(pathname)}</Head>;
}
