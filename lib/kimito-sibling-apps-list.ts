/**
 * ★正本: kimito-link/kimitolink-linktree の shared/kimito-hub/kimito-sibling-apps-list.ts
 *   姉妹サービス側のこのファイルは自動同期で上書きされる。直接編集せず、正本を直すこと
 *   （本家 main にマージされると、各姉妹リポに同期 PR が自動で立つ）。
 *
 * kimito.link シリーズのアプリの名簿と、「押したらどこへ行くか」の決め方（React / Expo 用・依存なし）。
 * 見た目は各アプリが自分の部品で描く。ここは名簿と判定だけ。
 * Vanilla JS 版は kimito-sibling-apps.js（同じ名簿・同じ決め方。kimito-sibling-apps.test.ts が見張る）。
 *
 * ★なぜ要るか（2026-12-24 りんく「全部のアプリに置いて、いろんなアプリに行けるような導線を」）:
 *   姉妹アプリへの入口がアプリごとにばらばらで、すれ違ひは kimito.link だけ、エクソソームは無し、
 *   Voice はアプリの中だと押せない文字だった。名簿と決め方をここに1つにして、全アプリで同じにする。
 *
 * ★決め方:
 *   - アプリの中（iOS / Android）: その OS のストアのページを開く。iOS で Google Play は出さない
 *     （Apple 2.3.10）。その OS のストアに出ていないアプリは並べない。
 *   - Web: そのサービスの Web 版を開く。ストアのボタンは端末に合わせて（iPhone は App Store、
 *     Android は Google Play、PC は両方）。
 *   - 自分自身は並べない。
 *   - ストアの URL は公開中のものだけ入れる（未公開のストアは出さない）。
 *   - 価格・購入の言葉は出さない（アプリ内に出るため）。
 *
 * ★名簿の正本は本家 app.config.json（siblingServices と、本家自身の stores）。変えるときは本家に合わせる。
 */

export type KimitoAppKey = "kimito" | "surechigai" | "exosome" | "doin" | "voice";
export type KimitoPlatform = "ios" | "android" | "web";
export type KimitoStore = "ios" | "android";

export type KimitoSiblingApp = {
  key: KimitoAppKey;
  name: string;
  /** 一覧で出す1行の説明 */
  tagline: string;
  /** Web 版の入口 */
  webUrl: string;
  iconUrl: string;
  iosAppStoreUrl?: string;
  playStoreUrl?: string;
};

export const KIMITO_SIBLING_APPS_TITLE = "kimito.link のほかのアプリ";
export const KIMITO_STORE_LABEL: Record<KimitoStore, string> = {
  ios: "App Store",
  android: "Google Play",
};

/** 本家 app.config.json の写し（★正本は本家）。並びは本家 → siblingServices の順。 */
export const KIMITO_SIBLING_APPS: readonly KimitoSiblingApp[] = [
  {
    key: "kimito",
    name: "kimito.link（キミトリンク）",
    tagline: "Xのプロフィールに貼る、あなた公式のリンクまとめページ。",
    webUrl: "https://kimito.link/",
    iconUrl: "https://kimito.link/icons/icon-512.png",
    iosAppStoreUrl: "https://apps.apple.com/jp/app/id6782380276",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.kimito.link.linktree",
  },
  {
    key: "surechigai",
    name: "君斗りんくのすれ違ひ通信",
    tagline: "歩いた足あとが消えずに残る。すれ違った推しやクリエイターと出会い、思い出の場所をたどれる。",
    webUrl: "https://surechigai.kimito.link/",
    iconUrl: "https://surechigai.kimito.link/pwa-icon-512.png",
    iosAppStoreUrl: "https://apps.apple.com/jp/app/id6796909175",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.kimito.link.surechigai",
  },
  {
    key: "exosome",
    name: "ゆっくりエクソソーム",
    tagline: "ゆっくり3人組と毎日のセルフケアを積み上げる。点滴・サプリ・習慣を体内シグナルマップで見える化。",
    webUrl: "https://exosome.kimito.link/",
    iconUrl: "https://exosome.kimito.link/icons/icon-512.png",
    iosAppStoreUrl: "https://apps.apple.com/jp/app/id6775201794",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.kimito.link.yukkuriexosome",
  },
  {
    key: "doin",
    name: "君斗りんくの動員ちゃれんじ",
    tagline: "ライブに人を呼ぶまでを、ひとりで抱えずに進める。声かけの記録がそのまま実績になる。",
    webUrl: "https://doin.kimito.link/",
    iconUrl: "https://doin.kimito.link/logo512.png",
    iosAppStoreUrl: "https://apps.apple.com/jp/app/id6808515868",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.kimito.link.doinchallenge",
  },
  {
    key: "voice",
    name: "Kimito Link Voice",
    tagline: "推しの声で、そばに。声を届ける人と受け取る人をつなぐ。",
    webUrl: "https://voice.kimito.link/",
    iconUrl: "https://voice.kimito.link/images/pwa/icon-512.png",
    iosAppStoreUrl: "https://apps.apple.com/jp/app/kimito-link-voice/id6809058070",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.kimito.link.voice",
  },
];

export type KimitoSiblingStoreLink = { store: KimitoStore; href: string; label: string };

export type KimitoSiblingAppItem = KimitoSiblingApp & {
  /** 行を押したときの行き先（アプリ内はストア、Web は Web 版） */
  href: string;
  /** href がストアのページか */
  opensStore: boolean;
  /** 行の右に出すストアのボタン（アプリ内は自分の OS の1つ、Web は端末に合わせて） */
  stores: KimitoSiblingStoreLink[];
};

const IOS_STORE_RE = /^https:\/\/apps\.apple\.com\/[^\s"'<>]+$/;
const PLAY_STORE_RE = /^https:\/\/play\.google\.com\/store\/apps\/[^\s"'<>]+$/;

function storeUrl(app: KimitoSiblingApp, store: KimitoStore): string | null {
  const url = store === "ios" ? app.iosAppStoreUrl : app.playStoreUrl;
  if (typeof url !== "string") return null;
  return (store === "ios" ? IOS_STORE_RE : PLAY_STORE_RE).test(url) ? url : null;
}

/** Web で見せるストア: iPhone/iPad は App Store、Android は Google Play、それ以外（PC）は両方。 */
export function webStoresFor(userAgent: string | undefined): KimitoStore[] {
  const ua = userAgent ?? "";
  if (/iPhone|iPad|iPod/i.test(ua)) return ["ios"];
  if (/Android/i.test(ua)) return ["android"];
  return ["ios", "android"];
}

/**
 * 純関数: 並べるアプリと、押したときの行き先を決める。副作用なし。
 * @param self このアプリの key（並びから外す）
 * @param platform アプリの中なら "ios" / "android"、ブラウザなら "web"
 * @param userAgent Web のときだけ使う（ストアのボタンの出し分け）
 */
export function resolveKimitoSiblingApps(
  self: KimitoAppKey,
  platform: KimitoPlatform,
  userAgent?: string,
): KimitoSiblingAppItem[] {
  const out: KimitoSiblingAppItem[] = [];
  for (const app of KIMITO_SIBLING_APPS) {
    if (app.key === self) continue;
    if (platform === "web") {
      const stores = webStoresFor(userAgent)
        .map((store) => {
          const href = storeUrl(app, store);
          return href ? { store, href, label: KIMITO_STORE_LABEL[store] } : null;
        })
        .filter((s): s is KimitoSiblingStoreLink => s !== null);
      out.push({ ...app, href: app.webUrl, opensStore: false, stores });
      continue;
    }
    const href = storeUrl(app, platform);
    // その OS のストアに出ていないアプリは、アプリの中では並べない（Web 版へは送らない）。
    if (!href) continue;
    out.push({
      ...app,
      href,
      opensStore: true,
      stores: [{ store: platform, href, label: KIMITO_STORE_LABEL[platform] }],
    });
  }
  return out;
}
