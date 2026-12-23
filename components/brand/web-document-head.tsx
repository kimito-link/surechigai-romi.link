/**
 * Web タブタイトル / ファビコン — ゆっくりりんく（pnpm brand:icons）
 */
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

// iPhone の Smart App Banner の App Store ID（公開済みのときだけ。+html.tsx と同じ条件）
const SMART_BANNER_APP_ID = appConfig.stores.iosPublished ? appConfig.stores.ascAppId : null;

export function WebDocumentHead() {
  const pathname = usePathname();
  if (Platform.OS !== "web") return null;

  const canonical = canonicalUrlFor(pathname);
  const pageTitle = PAGE_TITLES[canonical ? canonical.slice(APP_ORIGIN.length) || "/" : ""] ?? PWA_APP_NAME;

  return (
    <Head>
      <title>{pageTitle}</title>
      {canonical ? <link rel="canonical" href={canonical} /> : null}
      {canonical ? <meta property="og:url" content={canonical} /> : null}
      {/* ページごとのバナー: app-argument をそのページの URL にして、アプリで同じ画面を開く */}
      {SMART_BANNER_APP_ID && canonical ? (
        <meta name="apple-itunes-app" content={`app-id=${SMART_BANNER_APP_ID}, app-argument=${canonical}`} />
      ) : null}
      {canonical ? <meta property="al:ios:url" content={canonical} /> : null}
      {canonical ? <meta property="al:android:url" content={canonical} /> : null}
      <meta property="al:ios:app_store_id" content={appConfig.stores.ascAppId} />
      <meta property="al:ios:app_name" content={PWA_APP_NAME} />
      <meta property="al:android:package" content={appConfig.stores.playPackageName} />
      <meta property="al:android:app_name" content={PWA_APP_NAME} />
      <meta name="application-name" content={PWA_APP_NAME} />
      <meta name="apple-mobile-web-app-title" content={PWA_APP_NAME} />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <link rel="manifest" href={MANIFEST_HREF} />
      <link rel="icon" href={TAB_ICON} type="image/png" sizes="48x48" />
      <link rel="shortcut icon" href={TAB_ICON} type="image/png" />
      <link rel="apple-touch-icon" sizes="180x180" href={APPLE_TOUCH_ICON} />
    </Head>
  );
}
