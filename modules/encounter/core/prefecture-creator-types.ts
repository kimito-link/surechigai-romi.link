/** 都道府県クリエイター一覧で共有する型（クライアント・サーバー共通）。 */

/** surechigai-nico の CreatorEntry 相当（一覧カード用・軽量） */
export type PrefectureCreatorListRow = {
  userId: number;
  displayName: string;
  twitterHandle: string | null;
  profileImage: string | null;
  /** X のフォロワー数。キャッシュに無い・0（未取得と区別できない）なら null（数字は作らない） */
  followersCount: number | null;
  /** kimito.link 公開プロフィール。あると確かめられたときだけ（押すとここ、無ければ /u/<shareSlug>） */
  kimitoProfileUrl: string | null;
  shareSlug: string | null;
  lastStayedAt: Date;
  isLive: boolean;
  /**
   * 属性カテゴリ（固定語彙の id。未設定なら空配列）。
   * ★「何が一致したか」を示すためだけに使う。相性スコアのような数字は作らない
   *   （modules/encounter/core/category.ts の方針）。
   */
  categories: string[];
};

export const LIVE_WINDOW_MS = 30 * 60 * 1000;

export type PrefectureCreatorRow = {
  userId: number;
  displayName: string | null;
  username: string | null;
  twitterId: string | null;
  profileImage: string | null;
  followersCount: number | null;
  /** kimito.link 公開ページ（主リンク） */
  kimitoLinkUrl: string | null;
  shareSlug: string | null;
  /** surechigai 共有地図（副リンク） */
  shareUrl: string | null;
  lastStayedAt: Date;
};

export type TwitterCacheInfo = {
  twitterUsername: string;
  twitterId: string | null;
  displayName: string | null;
  profileImage: string | null;
  followersCount: number | null;
};

export type TwitterFollowInfo = {
  twitterUsername: string | null;
  twitterId: string | null;
};

export type PrefectureCreatorUserInput = {
  userId: number;
  name: string | null;
  openId: string;
  shareSlug: string | null;
  lastStayedAt: Date | null;
  /** users.twitterUsername（Clerk 同期済み） */
  storedTwitterUsername?: string | null;
  storedTwitterId?: string | null;
};

export type CreatorLinkInput = {
  username: string | null;
  kimitoLinkUrl: string | null;
  shareSlug: string | null;
  shareUrl: string | null;
};
