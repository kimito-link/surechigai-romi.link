// Load environment variables with proper priority (system > .env)
import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";
import { withAppBuildGradle, type ConfigPlugin } from "expo/config-plugins";
import appConfigJson from "./app.config.json" with { type: "json" };

const bundleId = appConfigJson.identity.bundleId;
const scheme = appConfigJson.identity.iosScheme;

const APP_VERSION = appConfigJson.stores.marketingVersion;

const env = {
  appName: appConfigJson.identity.displayName,
  appSlug: appConfigJson.identity.shortName,
  scheme,
  iosBundleId: bundleId,
  androidPackage: appConfigJson.stores.playPackageName,
  appVersion: APP_VERSION,
};

const config: ExpoConfig = {
  name: env.appName,
  slug: env.appSlug,
  version: env.appVersion,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: env.scheme,
  /* ★light 固定（2026-10-26）。
     dark のままだと iOS の Launch Screen が、暗色バリエーションを持たない
     名前付き色を黒で描く。実機録画は「アイコンをタップすると約1秒の黒→本編が急に出る」。
     画面自体は明色（#E2EDF7 / #F0F4F8）なので、システム全体も light に揃える。
     splash に dark.backgroundColor を足すと、プラグインが UIUserInterfaceStyle を
     Automatic に上書きし、暗い端末でルートビューが再び黒になる。だから dark は足さない。 */
  userInterfaceStyle: "light",
  backgroundColor: "#E2EDF7",
  // newArchEnabled / android.edgeToEdgeEnabled は Expo SDK 55 以降は常に有効で、設定項目ごと無くなった（2026-12-21、SDK 58 へ更新）
  ios: {
    // iPhone 専用（2026-08-07）。CI は Capacitor 時代から
    // TARGETED_DEVICE_FAMILY = "1" を強制しており、その意図に合わせる。
    // App Store は iPad 対応を宣言すると iPad でのスクショと動作を要求する
    // （Guideline 2.1(a)「iPad で期待どおり動くこと」）。
    // 位置情報アプリで iPad の需要は薄く、審査変数を増やすだけなので false。
    supportsTablet: false,
    backgroundColor: "#E2EDF7",
    bundleIdentifier: env.iosBundleId,
    // ★associatedDomains（applinks:）はまだ入れない。iOS の提出はリポの外の固定プロファイルで署名するため、
    //   App ID に Associated Domains を足してプロファイルを作り直す前に入れると、次の版の書き出しが落ちる。
    //   Web 側の public/.well-known/apple-app-site-association は先に置いてある（入れても害はない）。
    infoPlist: {
      // ★サインインの確認（「“〇〇”がサインインのために“x.com”を使用しようとしています」）などに出る名前。
      //   prebuild は CFBundleName を $(PRODUCT_NAME)＝"app" にするため、iOS 1.0.6/1.0.7 の実機で
      //   「“app”が…」と出ていた（2026-12-29 の試用版の録画で確認。CFBundleDisplayName は正しかった）。
      //   CFBundleName は 15 文字までなので短い名前にする。
      CFBundleName: "すれ違ひ通信",
      // 「記録」だけでなく「他の利用者に市区町村粒度で共有される」ことまで書く。
      // 実態より狭い説明は Guideline 5.1.2(目的外利用)の指摘余地になるため。
      NSLocationWhenInUseUsageDescription:
        "すれ違った場所を記録して思い出の場所を後からたどるため、および近くにいた他の利用者とのすれ違いを市区町村の粒度で表示するために使用します",
      // 標準HTTPS(TLS)以外の独自暗号化を実装していないため輸出コンプライアンス対象外。
      // これが無いとASC提出前に手動設定を求められる（今回のビルドログで検出）。
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#00427B",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    backgroundColor: "#E2EDF7",
    predictiveBackGestureEnabled: false,
    package: env.androidPackage,
    // FOREGROUND_SERVICE は要求しない。バックグラウンド位置取得(TaskManager /
    // startLocationUpdatesAsync)の実装が 0 件で、位置取得は前景の
    // requestForegroundPermissionsAsync のみ（hooks/use-live-presence.ts）。
    // 使わない権限を宣言すると Google Play で用途申告を求められ審査が滞る。
    permissions: ["POST_NOTIFICATIONS", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          {
            scheme: env.scheme,
            host: "*",
          },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
      // 共有 URL（/u/<slug>）を押したらアプリの同じ画面が開く。確認の相手は public/.well-known/assetlinks.json
      // （Play のアプリ署名の SHA-256 が分かったら置く。置くまではブラウザで開くだけで害はない）。
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          {
            scheme: "https",
            host: appConfigJson.identity.productionDomain,
            pathPrefix: "/u/",
          },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    [
      "expo-router",
      {
        origin: "https://surechigai.kimito.link",
        asyncRoutes: {
          web: true,
          default: "development",
        },
      },
    ],
    [
      "expo-splash-screen",
      {
        /* ★2026-08-23 に方式を直した。それまでの見え方と、なぜ直すか:

           旧: 背景を焼き込んだ**ネイビーの正方形** 600px を imageWidth:200 で置いていた。
           expo-splash-screen は 288dp キャンバスに画像を中央合成し、**背景は自分で敷く**
           （@expo/prebuild-config の withAndroidSplashImages.js:166）。
           そこへ不透過の正方形を渡すと 288dp 全面がネイビーで埋まり、
           ★Android 12+ が**円形にトリミング**するので「ネイビーの円」になっていた。
           実測: 生成物の絵柄 bbox 287x287dp / 半対角 202.9dp に対し
           ★安全円の半径は 96.0dp（Android 公式: 288dp キャンバス・直径192dp の円）。

           新: 画像は**透過PNG 1024px**（Expo 公式の推奨サイズ）。絵柄は安全円の内側
           （実測: 半対角比 0.285 < 0.333）。背景は下の backgroundColor に任せる。 */
        /* Android 12+ は円形マスクなので、ここは安全円に収まる透過アイコン。
           iOS は円形マスクが無く、下の ios.image で全面の構図を出す。 */
        image: "./assets/images/splash-icon.png",
        /* dp 指定（px ではない）。Android xxxhdpi は 4x なので 240dp → 960px を要求する。
           素材が 1024px あるのでアップスケールは起きない（ここが 1024 にした理由）。

           ★240 の根拠（実測から逆算）: 透過にしたことで絵柄の半対角は 43.0dp まで縮み、
           安全円の半径 96.0dp に対して **2.23倍の余裕**ができた。
           そのまま 150 だと画面で小さく見えて寂しいので上げる。
           ただし安全円ぎりぎり(335 相当)は機種差で切れるため、余裕の8割程度に留める。
           ★不透過だった旧素材では 136 が数学的上限だった。透過にして初めて大きくできる。 */
        imageWidth: 240,
        resizeMode: "contain",
        /* ★本体の地色と揃える（チカつき対策）。
           旧構成は splash=#00427B（ネイビー）→ 本体=#F0F4F8（ほぼ白）で、
           起動直後に**濃紺から白へ切り替わる**のが見えていた。
           PWA manifest(#E2EDF7) と Web のスプラッシュ地も明色なので、
           ★4箇所のうちネイティブだけが違う状態だった。明色側へ寄せる。 */
        backgroundColor: "#E2EDF7",
        ios: {
          /* ワードマーク・ピン・ゆっくり・タグラインを1枚に焼いた透過PNG。
             地色は backgroundColor。最初の JS フレーム（BrandLoadingScreen）と同じ絵。 */
          image: "./assets/images/splash-composition.png",
          /* 390pt 幅の約 77%。Web の min(78vw, 420px) と揃える。 */
          imageWidth: 300,
          resizeMode: "contain",
          backgroundColor: "#E2EDF7",
        },
        android: {
          image: "./assets/images/splash-icon.png",
          imageWidth: 240,
          resizeMode: "contain",
          backgroundColor: "#E2EDF7",
        },
      },
    ],
    /* ルートビューの下地。スプラッシュが外れた直後の1フレームが黒／白にならない。 */
    "expo-system-ui",
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          // ★R8（2026-12-14）。Google Play は 2027-02-15 から、DEX が 10MB 以上のアプリに
          //   「最適化・縮小・難読化がそれぞれ 25% 以上」を求める。届かないと表示順位や公開に制限がかかる。
          //   R8 無しの build 607 は難読化 1%・DEX 26.4MB だった（Play Console の App Bundle Explorer）。
          //   - Expo 54 の雛形は proguard-android.txt（-dontoptimize 入り）なので、最適化の効く
          //     proguard-android-optimize.txt への差し替えを下の withAndroidR8OptimizePreset が行う（できなければ prebuild を止める）。
          //   - リソースの縮小（shrinkResources）は基準に関係しないので入れない（通知アイコン等を
          //     名前で引くライブラリが壊れる危険だけが増える）。
          //   - 難読化の対応表（mapping）は AAB に同梱され、Play が自動で使う。
          //     android-play-release.yml が同梱を確かめてから提出する。
          //   PR では android-r8-probe.yml がリリースビルドをエミュレータで起動して落ちないことを確かめる。
          enableMinifyInReleaseBuilds: true,
          // クラッシュの行番号を Play / Sentry で読めるように残す（名前の難読化はそのまま効く）
          // ★2026-12-24: Expo のレコード（モジュールに渡すオプション）の目印 @Field / @Required の
          //   名前を R8 が変えると、Kotlin リフレクションの findAnnotation<Field>() が項目を見つけられず、
          //   SecureStoreOptions への変換が NPE になる → ログイン情報が読めず起動画面で止まる
          //   （Play の 1.0.4 / versionCode 609 で実機確認。落ちないので起動確認の検査では見えない）。
          extraProguardRules: [
            "-keepattributes SourceFile,LineNumberTable",
            "-renamesourcefileattribute SourceFile",
            "-keep @interface expo.modules.kotlin.records.Field",
            "-keep @interface expo.modules.kotlin.records.Required",
          ].join("\n"),
        },
      },
    ],
    "expo-asset",
    // expo-audio / expo-video は **依存ごと削除した**（2026-08-12）。
    //
    // ⚠️ プラグイン登録から外すだけでは足りない。
    //    以前は「plugins に載せない」対応だけしていたが、
    //    パッケージが node_modules にある限り Android のマニフェストマージが働き、
    //    expo-audio が宣言する FOREGROUND_SERVICE_MEDIA_PLAYBACK が
    //    アプリ本体の AndroidManifest に入ってしまう。
    //    その結果 Play Console に「フォアグラウンドサービスの権限」の申告が要求され、
    //    しかも「その他」を選ぶと**用途を示す動画の提出**まで求められた（実際に詰まった）。
    //    使っていない権限のために動画を作るのは本末転倒なので、依存を消すのが正解。
    //
    // 実測: app/ components/ lib/ hooks/ modules/ features/ からの import は 0 件、
    //       他パッケージからの依存も 0 件。
    // LP の BGM は public/lp/app.js の素の Web Audio で鳴らしており expo-audio を使わない。
    // ネイティブで音声/動画を使う実装を入れる時に、pnpm add で戻すこと。
    "expo-font",
    "expo-web-browser",
    [
      /* ★2026-12-21（Expo SDK 58 へ更新）: expo-location の config plugin は plugins に書かなくても prebuild で効く。
         58 の版は既定で Info.plist に NSMotionUsageDescription（動きの検知）と
         NSLocationTemporaryUsageDescriptionDictionary（一時的に正確な位置）を足す（Expo 54 の Info.plist と見比べて実測）。
         このアプリはどちらも使っていない（Pedometer・requestTemporaryFullAccuracyAsync の呼び出しは 0 件）。
         使わない利用目的が Info.plist に増えると App Review で用途を問われるので、両方とも出さない。
         motionUsagePermission: false は Podfile の expo.location.motionActivityEnabled=false になり、
         動きの検知のコード自体もビルドから外れる（expo-location の ExpoLocation.podspec）。
         位置の利用目的（NSLocationWhenInUseUsageDescription）は上の ios.infoPlist の文のまま変わらない。 */
      "expo-location",
      {
        motionUsagePermission: false,
        locationFullAccuracyPermission: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: {
      projectId: "a58f673f-25cd-4713-9d1c-0d1062a68426",
    },
  },
};

/**
 * R8 を「最適化あり」で動かす（できなければ prebuild を止める）。
 * 古い Expo の雛形は proguard-android.txt（中に -dontoptimize がある）を使うため、
 * minify を有効にしても最適化率が 0% のままになる。Play の基準は最適化も 25% 以上。
 * 雛形の書き方が変わって差し替えられなかったときは、黙って通さず prebuild を止める。
 */
const withAndroidR8OptimizePreset: ConfigPlugin = (cfg) =>
  withAppBuildGradle(cfg, (mod) => {
    const before = mod.modResults.contents;
    const after = before.replace(
      /getDefaultProguardFile\((["'])proguard-android\.txt\1\)/g,
      'getDefaultProguardFile("proguard-android-optimize.txt")',
    );
    if (!after.includes("proguard-android-optimize.txt")) {
      throw new Error(
        "[R8] android/app/build.gradle に proguard-android-optimize.txt を設定できませんでした。雛形が変わっていないか確認してください。",
      );
    }
    if (!/minifyEnabled\s+enableMinifyInReleaseBuilds/.test(after)) {
      throw new Error(
        "[R8] android/app/build.gradle の release に minifyEnabled enableMinifyInReleaseBuilds がありません。雛形が変わっていないか確認してください。",
      );
    }
    mod.modResults.contents = after;
    return mod;
  });

export default withAndroidR8OptimizePreset(config);
