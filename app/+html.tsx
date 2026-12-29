import { ScrollViewStyleReset, useServerDocumentContext } from "expo-router/html";
import { PWA_APP_NAME, webDocumentHeadElements } from "@/components/brand/web-document-head";
import { APP_ORIGIN, MARKETING_URL } from "@/lib/site-urls";
import { palette } from "@/theme/tokens/palette";
import { BOOT } from "@/theme/tokens/boot";
// ログイン中ヒントの「ゲストでも Clerk が書くキー」の除外リスト（lib/clerk-public-routes.ts が正本。下の判定スクリプトに埋め込む）
import { NON_SESSION_CLERK_STORAGE_KEYS } from "@/lib/clerk-public-routes";
// ★起動画面の絵を CSS に直接埋め込む（data URI）。このファイル（Node 側の静的レンダリング専用）だけが import する。
import { BOOT_SPLASH_DATA_URI } from "@/theme/tokens/boot-splash-data";
import { ROOT_VIEWPORT_CONTENT } from "@/shared/web-viewport";
import appConfig from "@/app.config.json";
import type { PropsWithChildren } from "react";
import { hydrationGuardScript } from "@/lib/web/hydration-guard-script";

/**
 * This file is web-only and used to configure the root HTML for every web page during static rendering.
 * The contents of this function only run in Node.js environments and do not have access to the DOM or browser APIs.
 */
// iPhone の Safari 用バナー(Smart App Banner)の App Store ID。lib/store-links.ts と同じく、
// 公開済み(iosPublished)のときだけ出す(未公開の ID で 404 に送らない)。
// 決まり: kimito-link/web-ios-android docs/ai-rules/15_APP_LINK_FROM_WEB.md
const SMART_BANNER_APP_ID = appConfig.stores.iosPublished ? appConfig.stores.ascAppId : null;


// expo-router 58 の書き出しは、Root に今のページの pathname を渡す（@expo/router-server の renderStreamingContent）。
export default function Root({ children, pathname }: PropsWithChildren<{ pathname?: string }>) {
  const enableSpeedInsights = process.env.NODE_ENV === "production";
  // ★2026-12-21（Expo SDK 58 へ更新）: expo-router 58 からは、書き出しが作る CSS・JS・メタ情報を
  //   ここで自分で差し込む（headNodes / bodyNodes）。差し込まないと型もビルドも通るのに、HTML に
  //   global.css（NativeWind）の <link> も JS の <script> も入らない（Expo 54 と同じ書き出しを見比べて実測:
  //   index.html の stylesheet 0 件・script 1 件だけ）。動員ちゃれんじ #147 と同じ直し方。
  //   __tests__/html-root-server-document.test.ts が外れないように止める。
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();

  return (
    <html {...htmlAttributes} lang="ja" style={{ backgroundColor: BOOT.background }}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="color-scheme" content="light" />
        <meta name="viewport" content={ROOT_VIEWPORT_CONTENT} />
        {hydrationGuardScript(pathname) ? (
          <script dangerouslySetInnerHTML={{ __html: hydrationGuardScript(pathname) as string }} />
        ) : null}
        {/* ページ名・canonical・og:url・manifest・アイコン（今のパスから。WebDocumentHead と同じ元）。 */}
        {/* ★2026-12-21（Expo SDK 58）: 画面の <Head> が書き出した HTML に入らなくなったので、ここで焼く。 */}
        {/* data-rh="true" 付きなので、ブラウザでは Helmet が置き換える（Expo 54 の書き出しと同じ形）。 */}
        {webDocumentHeadElements(pathname, { staticExport: true })}
        {/* 既定のタイトル・説明（改ざん検知対策: 正規の内容を明示。各画面で上書き可） */}
        <title>{PWA_APP_NAME}</title>
        <meta
          name="description"
          content="位置情報で近くにいた人とすれ違える、無料のすれ違ひ通信アプリ。キミの現在地を刻んで、あとからその場所をたどれる。"
        />
        <meta name="robots" content="index, follow" />
        {/* canonical / og:url は画面ごとに WebDocumentHead（components/brand/web-document-head.tsx）が今のパスで書く。
            ここで全ページに「/」を焼くと、/support 等が全部トップの複製扱いになり検索に載らない（2026-12-05）。 */}
        <link rel="alternate" href={MARKETING_URL} title="kimito.link 公式紹介" />
        {SMART_BANNER_APP_ID ? (
          <meta name="apple-itunes-app" content={`app-id=${SMART_BANNER_APP_ID}, app-argument=${APP_ORIGIN}/`} />
        ) : null}
        {/* OGP / Twitter Card */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="君斗りんくのすれ違ひ通信" />
        <meta property="og:title" content="君斗りんくのすれ違ひ通信｜現在地でつながる、すれ違ひ通信" />
        <meta
          property="og:description"
          content="位置情報で近くにいた人とすれ違える、無料のすれ違ひ通信アプリ。キミの現在地を刻んで、あとからその場所をたどれる。"
        />
        <meta property="og:image" content={`${APP_ORIGIN}/og-default.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="君斗りんくのすれ違ひ通信｜現在地でつながる、すれ違ひ通信" />
        <meta
          name="twitter:description"
          content="位置情報で近くにいた人とすれ違える、無料のすれ違い通信アプリ。"
        />
        <meta name="twitter:image" content={`${APP_ORIGIN}/og-default.png`} />
        {/* Preconnect: 自サイトのみ（Clerk は /sign-in 画面だけで preconnect — kimito 準拠） */}
        <link rel="preconnect" href={APP_ORIGIN} />
        <link rel="dns-prefetch" href={APP_ORIGIN} />
        {/* PWA / favicon — ゆっくりりんく（pnpm brand:icons） */}
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48" />
        <link rel="shortcut icon" href="/favicon-48.png" type="image/png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/pwa-icon-180.png" />
        {/* iOS Safari PWA（ホーム画面追加後）の起動スプラッシュ。
            manifest.json だけでは iOS はロゴ入りスプラッシュを生成しないため、
            デバイス解像度ごとに個別画像+media queryが必要（pnpm brand:icons で生成）。 */}
        {/* ★2026-08-16: iPhone 16 Pro / Pro Max の定義が無く、実機PWAで
            スプラッシュが一度も出ていなかった（実機録画で確認）。iOS は解像度が
            一致しない apple-touch-startup-image を無視するので、機種が増えたら
            scripts/sync-brand-icons.py の IOS_STARTUP_SIZES と両方に足すこと。 */}
        {/* SPLASH-LINKS:BEGIN — 自動生成。手で編集しない（pnpm splash:sync で再生成） */}
        {/* iPhone SE 4-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-640x1136.eef6d7df045a.png"
          media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 320px) and (device-height: 568px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPhone 8 */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-750x1334.9284261b0802.png"
          media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 375px) and (device-height: 667px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPhone 11 */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-828x1792.38dbd46e5661.png"
          media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 414px) and (device-height: 896px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPhone 13 mini */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1080x2340.a0add705dad8.png"
          media="(device-width: 360px) and (device-height: 780px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 360px) and (device-height: 780px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 11 Pro */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1125x2436.0f68a1bcd3cc.png"
          media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 375px) and (device-height: 812px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 16e */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1170x2532.397ff9ce2e2f.png"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 390px) and (device-height: 844px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 16 */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1179x2556.8adbc2463bda.png"
          media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 393px) and (device-height: 852px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 17 Pro */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1206x2622.818220e074f6.png"
          media="(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 402px) and (device-height: 874px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 8 Plus */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1242x2208.b5b2c2941e40.png"
          media="(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 414px) and (device-height: 736px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 11 Pro Max */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1242x2688.82d600ac15c7.png"
          media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 414px) and (device-height: 896px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone Air */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1260x2736.745c0d45eb63.png"
          media="(device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 420px) and (device-height: 912px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 14 Plus */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1284x2778.3887828ef464.png"
          media="(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 428px) and (device-height: 926px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 16 Plus */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1290x2796.5bc229866291.png"
          media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 430px) and (device-height: 932px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPhone 17 Pro Max */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1320x2868.0a14909cd7d8.png"
          media="(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait), (device-width: 440px) and (device-height: 956px) and (resolution: 3dppx) and (orientation: portrait)"
        />
        {/* iPad mini 8.3-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1488x2266.650184b7c0c9.png"
          media="(device-width: 744px) and (device-height: 1133px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 744px) and (device-height: 1133px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 9.7-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1536x2048.ba44b35cb1fa.png"
          media="(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 768px) and (device-height: 1024px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad 10.2-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1620x2160.4d386016033b.png"
          media="(device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 810px) and (device-height: 1080px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Air 11-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1640x2360.cb4fb7188c3f.png"
          media="(device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 820px) and (device-height: 1180px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 10.5-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1668x2224.747a5db1dfba.png"
          media="(device-width: 834px) and (device-height: 1112px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 834px) and (device-height: 1112px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 11-inch 1st–4th generation */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1668x2388.9db845186619.png"
          media="(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 834px) and (device-height: 1194px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 11-inch 5th and 6th generation */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-1668x2420.270fcfeb6805.png"
          media="(device-width: 834px) and (device-height: 1210px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 834px) and (device-height: 1210px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 12.9-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-2048x2732.d03d62d37bba.png"
          media="(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 1024px) and (device-height: 1366px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* iPad Pro 13-inch */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/ios-2064x2752.29077d6d3492.png"
          media="(device-width: 1032px) and (device-height: 1376px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait), (device-width: 1032px) and (device-height: 1376px) and (resolution: 2dppx) and (orientation: portrait)"
        />
        {/* フォールバック（media省略）: 未知の新機種の保険 */}
        <link rel="apple-touch-startup-image" href="/splash/ios-fallback.5bc229866291.png" />
{/* SPLASH-LINKS:END */}
        {/* ★2026-10-05: theme-color を本体の地色 #E2EDF7（palette.kimitoBlueSoft ＝
            manifest.background_color ＝ ブートベール地）にそろえた。
            それまでは紺 #00427B で、Android(WebAPK) の実機録画では
            「OS起動画面のステータスバー＝manifest.theme_color(紺)」→「Chrome の窓へ切り替わった
            一瞬だけ明色」→「この meta が効いて紺」と、起動のたびに紺→明→紺の往復が見えていた。
            地色と同じ明色にすれば、どの段階でも同じ色になり往復が消える。
            値は manifest.json の theme_color と同じであること（__tests__/manifest-background-color.test.ts
            と scripts/check-pwa-splash.mjs の 2b が照合する）。 */}
        <meta name="theme-color" content={palette.kimitoBlueSoft} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {/* iOS standalone のステータスバー。地色が明色なので default（黒文字）のまま。
            black-translucent にすると白文字が明色地に乗って読めなくなる。 */}
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="application-name" content={PWA_APP_NAME} />
        <meta name="apple-mobile-web-app-title" content={PWA_APP_NAME} />
        {/*
          Disable body scrolling on web. This makes ScrollView components work closer to how they do on native.
          However, body scrolling is often nice to have for mobile web. If you want to enable it, remove this line.
        */}
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: `
          :root {
            --color-background: #F0F4F8;
            --color-surface: #FFFFFF;
            --color-foreground: #0F172A;
            --color-primary: #00427B;
            --color-muted: #475569;
            --color-border: #E2E8F0;
            color-scheme: light;
          }
          /* 最初の塗りの地色は起動画面と同じ。本体のページ地は #root 側。
             白や黒を先に塗ると、絵が出る前に別の画面が1枚挟まる。 */
          html, body {
            background-color: ${BOOT.background} !important;
            color-scheme: light;
          }
          html {
            overflow-x: hidden;
            overflow-x: clip;
            max-width: 100%;
            width: 100%;
          }
          body {
            font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Hiragino Sans", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif;
            text-rendering: optimizeSpeed;
            overflow-x: hidden;
            overflow-x: clip;
            max-width: 100%;
            width: 100%;
            overscroll-behavior-x: none;
            touch-action: pan-y pinch-zoom;
          }
          #root { background-color: var(--color-background); min-height: 100%; max-width: 100%; overflow-x: clip; }
          /* 起動画面はログイン中ヒントか PWA のとき、<head> 末尾のスクリプトが data-auth-boot を付けて出す（未ログインは出さない）。
             スクリプトで出し分けすると、決まるまでの1フレームが別の色になる。
             絵は data URI。外部の CDN も画像の取得も待たない（ロックダウンモードでも同じ）。
             解除は最初の実画面のあと1回だけフェード。スピナーは置かない。 */
          html[data-auth-boot="1"] #root { visibility: hidden; }
          html[data-boot-leave="1"] #root { visibility: visible; }
          #romi-boot-veil {
            display: flex;
            position: fixed;
            inset: 0;
            z-index: 2147483646;
            background-color: ${BOOT.background};
            align-items: center;
            justify-content: center;
            opacity: 1;
            transition: opacity ${BOOT.fadeMs}ms ease;
          }
          html[data-boot-leave="1"] #romi-boot-veil { opacity: 0; }
          html:not([data-auth-boot="1"]) #romi-boot-veil {
            visibility: hidden;
            pointer-events: none;
            opacity: 0;
          }
          #romi-boot-veil .romi-boot-art {
            width: ${BOOT.artWidth};
            aspect-ratio: ${BOOT.artWidthPx} / ${BOOT.artHeightPx};
            max-width: 100%;
            background-image: url("${BOOT_SPLASH_DATA_URI}");
            background-size: contain;
            background-position: center;
            background-repeat: no-repeat;
          }
          #romi-boot-veil .romi-boot-sr {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
            color: ${BOOT.titleColor};
          }
          @media (prefers-reduced-motion: reduce) {
            #romi-boot-veil { transition: none; }
          }
        `}} />
        {/* ログイン中ヒントの判定（lib/clerk-public-routes.ts と同じ条件）。
            ★2026-12-08 りんくさん決定（Core Web Vitals）: 起動画面はログイン中のヒントがあるか
            PWA standalone のときだけ出す。未ログインの人には静的 HTML の中身を最初から見せる
            （遅いスマホで約6秒ロゴだけが出ていた）。<head> の最後で同期実行するので、
            <body> の最初の描画より前に属性が決まる（1フレームのちらつきは出ない）。
            6秒で外すのは解除し忘れの保険。絵のフェードは lib/boot-veil.ts。 */}
        <script
          dangerouslySetInnerHTML={{
            /* ★2026-09-29: __client_uat（.kimito.link 共有Clerk cookie）チェックを追加。
               lib/clerk-public-routes.ts の hasClerkSessionHint() と同じ判定条件を、
               このファイルは静的レンダリング専用（TSを直接importできない）ため
               独立したJS文字列として複製している。両者がドリフトしないことは
               __tests__/guest-shell-no-clerk-chunk.test.ts で契約化する想定。
               設計: DESIGN-kimito-family-prepaint-auth-mode-2026-09-29.md

               ★2026-09-29実損修正: Clerk はドメイン接尾辞付き __client_uat_<suffix> を
               __client_uat（接尾辞無し）と併置することがある（本番実測で確認）。
               String#match は最初の1件しか返さないため、接尾辞付きの'0'が先に
               マッチするとログイン済みでもゲスト誤判定していた。matchAll非対応の
               古いブラウザにも配るES5的なコードのため、正規表現のgフラグ+execの
               ループで全件を見て、いずれか1つでも'0'以外ならログイン済みとする。 */
            __html: `(function(){try{var h=false;var re=/(?:^|;\\s*)__client_uat[^=]*=([^;]*)/g;var m;while((m=re.exec(document.cookie))){if(m[1]&&m[1]!=="0"){h=true;break}}var ls=window.localStorage;if(!h&&ls&&ls.getItem("manus-runtime-user-info")){h=true}else if(!h&&ls){var ig=${JSON.stringify(NON_SESSION_CLERK_STORAGE_KEYS)};for(var i=0;i<ls.length;i++){var k=ls.key(i);if(k&&k.toLowerCase().indexOf("clerk")!==-1&&ig.indexOf(k)===-1){h=true;break}}}if(!h&&document.cookie&&document.cookie.indexOf("__session=")!==-1){h=true}var pwa=false;try{pwa=(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true}catch(e2){}if(h||pwa){document.documentElement.setAttribute("data-auth-boot","1")}window.setTimeout(function(){document.documentElement.removeAttribute("data-auth-boot");document.documentElement.removeAttribute("data-boot-leave")},6000)}catch(e){}})();`,
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {/* 起動画面の実DOM。擬似要素は iOS の PWA で描かれないので、本物の要素で描く。
            <html data-auth-boot> があるときだけ見える。children より前。 */}
        <div id="romi-boot-veil">
          <div className="romi-boot-art" aria-hidden="true" />
          <p className="romi-boot-sr">{BOOT.tagline}</p>
        </div>
        {children}
        {bodyNodes}
        {enableSpeedInsights && (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){window.si=window.si||function(){(window.siq=window.siq||[]).push(arguments)};function load(){var s=document.createElement("script");s.src="/_vercel/speed-insights/script.js";s.defer=true;document.body.appendChild(s)}if(document.readyState==="complete"){load()}else{window.addEventListener("load",load,{once:true})}})();`,
            }}
          />
        )}
      </body>
    </html>
  );
}
