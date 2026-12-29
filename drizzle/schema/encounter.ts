/**
 * 君斗りんくのすれ違ひ通信: Encounter-related Schema Tables
 *
 * 設計書 V2-SURECHIGAI-DESIGN.md のデータ設計骨子をベースに、方針転換済み。
 * 正確な緯度経度（lat/lng/accuracyM）を保存し、削除しない（永続保存）。
 * すれ違いマッチング用に H3 res8 + 500mグリッドの丸め値（h3R8/latGrid/lngGrid）も併せて保持する。
 * DB: Railway PostgreSQL / pg-core
 */

import {
  pgTable,
  integer,
  varchar,
  text,
  timestamp,
  real,
  serial,
  uniqueIndex,
  index,
  boolean,
} from "drizzle-orm/pg-core";

// =============================================================================
// locations — 正確な緯度経度を永続保存（48h削除は廃止）。
// =============================================================================

export const locations = pgTable(
  "locations",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    /** H3 resolution 8 セル (約460m)。すれ違いマッチングに使う粗い粒度。 */
    h3R8: text("h3R8").notNull(),
    /**
     * H3 resolution 7 セル。h3R8 の cellToParent(7) から導出（併記）。
     * Tier2(3km)候補の近距離ステージ検索用。NULL = 未バックフィル（移行期のみ）。
     * 注意: visitedAreas.h3R7（直接 latLngToCell(lat,lng,7) で計算・タイムシフト専用）とは
     * 導出方法が異なり、同じ座標でもセルIDが一致しない（h3-jsの階層非整合性による既知の仕様）。
     * 両者は別テーブル・別用途であり直接比較しないこと。
     */
    h3R7: text("h3R7"),
    /**
     * H3 resolution 5 セル。h3R8 の cellToParent(5) から導出（併記）。
     * Tier3-4(10km/50km)候補の広域ステージ検索用。NULL = 未バックフィル（移行期のみ）。
     */
    h3R5: text("h3R5"),
    /** 500mグリッド丸め済み緯度（マッチング・互換用） */
    latGrid: real("latGrid").notNull(),
    /** 500mグリッド丸め済み経度（マッチング・互換用） */
    lngGrid: real("lngGrid").notNull(),
    /**
     * 正確な緯度（思い出の軌跡用）。後でその場所に行ける精度で残す。
     * 方針転換: 思い出をたどる/聖地巡礼のため、生座標を保存し48hでも消さない。
     * 自衛は移動専用アカウント運用に委ねる。NULL可（旧データ互換）。
     */
    lat: real("lat"),
    /** 正確な経度（思い出の軌跡用） */
    lng: real("lng"),
    /** 位置精度（メートル）。記録時の accuracy を残す。 */
    accuracyM: real("accuracyM"),
    municipality: text("municipality"),
    prefecture: varchar("prefecture", { length: 32 }),
    address: text("address"),
    /**
     * 記録地点の通りの名前（2026-12-29）。OSM に登録された道路名だけ。無い・怪しいときは NULL（作らない）。
     * チェックイン完了後に encounter.streetName が1回だけ調べて入れる（modules/encounter/core/street-name.ts）。
     */
    roadName: text("roadName"),
    recordedAt: timestamp("recordedAt").defaultNow().notNull(),
    /** NULL = 有効。ソフト削除（本人のみ地図から消す）。マッチング・公開からも除外。 */
    deletedAt: timestamp("deletedAt"),
    /** この足あと単体の公開設定。public=共有・県別一覧に反映 / private=自分だけ */
    visibility: varchar("visibility", { length: 16 }).default("public").notNull(),
    /**
     * 足あとの由来（2026-08-14 追加）。
     *   checkin = その場でのチェックイン（従来からの唯一の作られ方。既定値）
     *   photo   = 写真の EXIF から取り込んだ過去の足あと
     *   manual  = EXIF が無い写真を地図タップで指定したもの
     *
     * ★写真由来（photo/manual）は手続き側で visibility:"private" を明示的に渡す。
     *   スキーマ既定（public）は変えない。既定を反転すると既存の全足あとの意味が
     *   変わってしまうため（docs/photo-import-and-viral-DESIGN.md F-2）。
     * ★写真由来はすれ違いマッチングに参加させない。過去日付の在圏を遡って
     *   マッチさせると意味論が壊れ、他人の写真で偽の在圏を作れてしまう。
     */
    source: varchar("source", { length: 16 }).default("checkin").notNull(),
    /**
     * 本人が付けた施設・店名（自由入力＝「主張」）。
     * 逆ジオコーディング由来の address（＝「事実」）とは意図的に別列にしている。
     * 混ぜると地図上で真実と主張が区別できなくなる（docs/place-info-DESIGN.md 地雷4）。
     */
    placeName: varchar("placeName", { length: 120 }),
    /** 本人のメモ。API側で140字制限（hitokoto と同じ予算）。 */
    note: text("note"),
    /** メモの最終更新。鮮度表示（30日超は減光）に使う。NULL = メモなし。 */
    noteUpdatedAt: timestamp("noteUpdatedAt"),
  },
  (table) => [
    index("locations_h3R8_idx").on(table.h3R8),
    index("locations_userId_idx").on(table.userId),
    index("locations_recordedAt_idx").on(table.recordedAt),
    index("locations_h3R7_recordedAt_idx").on(table.h3R7, table.recordedAt),
    index("locations_h3R5_recordedAt_idx").on(table.h3R5, table.recordedAt),
  ]
);

export type Location = typeof locations.$inferSelect;
export type InsertLocation = typeof locations.$inferInsert;

// =============================================================================
// groupVisitReports — グループ内だけで使う訪問申告。
// =============================================================================

export const groupVisitReports = pgTable(
  "group_visit_reports",
  {
    id: serial("id").primaryKey(),
    /** 共有グループコードを SHA-256 でハッシュ化したキー。 */
    groupKey: varchar("groupKey", { length: 64 }).notNull(),
    /** ブラウザ/端末内で生成する匿名トークン。重複カウント緩和用。 */
    visitorToken: varchar("visitorToken", { length: 64 }),
    displayName: varchar("displayName", { length: 40 }).notNull(),
    placeName: varchar("placeName", { length: 120 }),
    note: text("note"),
    /** グループ内地図で使う正確な申告位置。 */
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    accuracyM: real("accuracyM"),
    /** 公開集計・近傍表示用の500m丸め座標。 */
    latGrid: real("latGrid").notNull(),
    lngGrid: real("lngGrid").notNull(),
    /** 500m級の近傍集計セル。 */
    h3R8: text("h3R8").notNull(),
    municipality: text("municipality"),
    prefecture: varchar("prefecture", { length: 32 }),
    address: text("address"),
    reportedAt: timestamp("reportedAt").defaultNow().notNull(),
  },
  (table) => [
    index("group_visit_reports_group_idx").on(table.groupKey),
    index("group_visit_reports_group_reported_idx").on(table.groupKey, table.reportedAt),
    index("group_visit_reports_group_h3_idx").on(table.groupKey, table.h3R8),
  ]
);

export type GroupVisitReport = typeof groupVisitReports.$inferSelect;
export type InsertGroupVisitReport = typeof groupVisitReports.$inferInsert;

// =============================================================================
// encounters — UNIQUE(userAId, userBId, dayKey)
// userAId < userBId に正規化（アプリ側で保証）
// dayKey = occurredAt の日付文字列 "YYYY-MM-DD"（生成列の代わりに text カラムで実現）
// =============================================================================

export const encounters = pgTable(
  "encounters",
  {
    id: serial("id").primaryKey(),
    /** 常に userAId < userBId となるよう正規化 */
    userAId: integer("userAId").notNull(),
    userBId: integer("userBId").notNull(),
    /**
     * すれ違いティア:
     * 1=500m すれ違い, 2=3km ご近所,
     * 3=10km 同じ街, 4=50km 同じ地域, 5=タイムシフト
     */
    tier: integer("tier").notNull(),
    /** H3 resolution 7 セル（表示粒度） */
    h3R7: text("h3R7"),
    areaName: text("areaName"),
    prefecture: varchar("prefecture", { length: 32 }),
    occurredAt: timestamp("occurredAt").defaultNow().notNull(),
    /** 日付文字列 "YYYY-MM-DD"。UNIQUE 制約のキーに使用 */
    dayKey: varchar("dayKey", { length: 10 }).notNull(),
    /** NULL = 未開封（封筒UI） */
    openedByA: timestamp("openedByA"),
    /** NULL = 未開封（封筒UI） */
    openedByB: timestamp("openedByB"),
  },
  (table) => [
    uniqueIndex("encounters_pair_day_uidx").on(table.userAId, table.userBId, table.dayKey),
    index("encounters_userA_idx").on(table.userAId),
    index("encounters_userB_idx").on(table.userBId),
    index("encounters_occurredAt_idx").on(table.occurredAt),
  ]
);

export type Encounter = typeof encounters.$inferSelect;
export type InsertEncounter = typeof encounters.$inferInsert;

// =============================================================================
// reactions — 一方向リアクション。UNIQUE(encounterId, senderId)
// =============================================================================

export const reactions = pgTable(
  "reactions",
  {
    id: serial("id").primaryKey(),
    encounterId: integer("encounterId").notNull(),
    senderId: integer("senderId").notNull(),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("reactions_encounter_sender_uidx").on(table.encounterId, table.senderId),
    index("reactions_encounterId_idx").on(table.encounterId),
  ]
);

export type Reaction = typeof reactions.$inferSelect;
export type InsertReaction = typeof reactions.$inferInsert;

// =============================================================================
// visitedAreas — 図鑑・軌跡用の粗い長期データ。UNIQUE(userId, h3R7)
// =============================================================================

export const visitedAreas = pgTable(
  "visited_areas",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    /** H3 resolution 7 セル（市区町村粒度の粗さ） */
    h3R7: text("h3R7").notNull(),
    municipality: text("municipality"),
    prefecture: varchar("prefecture", { length: 32 }),
    firstVisitedAt: timestamp("firstVisitedAt").defaultNow().notNull(),
    lastVisitedAt: timestamp("lastVisitedAt").defaultNow().notNull(),
    visitCount: integer("visitCount").default(1).notNull(),
  },
  (table) => [
    uniqueIndex("visited_areas_user_h3_uidx").on(table.userId, table.h3R7),
    index("visited_areas_userId_idx").on(table.userId),
    index("visited_areas_h3R7_idx").on(table.h3R7),
  ]
);

export type VisitedArea = typeof visitedAreas.$inferSelect;
export type InsertVisitedArea = typeof visitedAreas.$inferInsert;

// =============================================================================
// blocks — UNIQUE(blockerId, blockedId)
// =============================================================================

export const blocks = pgTable(
  "blocks",
  {
    id: serial("id").primaryKey(),
    blockerId: integer("blockerId").notNull(),
    blockedId: integer("blockedId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("blocks_pair_uidx").on(table.blockerId, table.blockedId),
    index("blocks_blockerId_idx").on(table.blockerId),
    index("blocks_blockedId_idx").on(table.blockedId),
  ]
);

export type Block = typeof blocks.$inferSelect;
export type InsertBlock = typeof blocks.$inferInsert;

// =============================================================================
// reports — 異なる reporter から3件で対象ユーザーを自動停止 (users.isSuspended)
// reason: inappropriate_hitokoto / spam / harassment / other
// =============================================================================

export const reports = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    reporterId: integer("reporterId").notNull(),
    targetUserId: integer("targetUserId").notNull(),
    /** NULL可（特定のすれ違いへの通報でない場合） */
    encounterId: integer("encounterId"),
    /** NULL可。足あとの場所メモへの通報のとき、対象の locations.id を指す。 */
    locationId: integer("locationId"),
    /**
     * reason: inappropriate_hitokoto | inappropriate_place_note | spam | harassment | other
     * CHECK制約はdrizzle-kitのcheck()で定義
     */
    reason: text("reason").notNull(),
    detail: text("detail"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("reports_targetUserId_idx").on(table.targetUserId),
    index("reports_reporterId_idx").on(table.reporterId),
  ]
);

export type Report = typeof reports.$inferSelect;
export type InsertReport = typeof reports.$inferInsert;

// =============================================================================
// userSettings — 位置一時停止・自宅セル自動マスク
// =============================================================================

export const userSettings = pgTable("user_settings", {
  /** users.id をPKとして1:1 */
  userId: integer("userId").primaryKey(),
  /** NULL = 停止していない。タイムスタンプ未来 = その時刻まで位置停止 */
  locationPausedUntil: timestamp("locationPausedUntil"),
  /**
   * 最頻セル（自宅推定）の H3 res8 セル ID。
   * NULL = マスクなし。このセルを含む locations は照合対象から除外。
   */
  homeMaskCell: text("homeMaskCell"),
  /**
   * 公開共有サムネ(/u/<slug> の OGP)で正確な現在地を出すか。
   * false（既定）= 市区町村粒度（500m丸め座標・町ズーム）で安全側。
   * true = 正確な座標（高ズーム）で「後でその場所に行ける」精度。
   */
  shareLocationPrecise: boolean("shareLocationPrecise").default(false).notNull(),
  /**
   * 軌跡の公開範囲:
   * private=本人のみ / link=共有URLを知っている人 /
   * acquaintance=すれ違った人 / public=県別一覧にも載る
   */
  trailVisibility: varchar("trailVisibility", { length: 16 })
    .default("public")
    .notNull(),
  /** レーダー上にいまの居場所をリアルタイム公開するか */
  livePresenceEnabled: boolean("livePresenceEnabled").default(false).notNull(),
  /** 直近のリアルタイム位置（livePresenceEnabled 時のみ更新） */
  livePresenceLat: real("livePresenceLat"),
  livePresenceLng: real("livePresenceLng"),
  livePresenceMunicipality: text("livePresenceMunicipality"),
  livePresenceUpdatedAt: timestamp("livePresenceUpdatedAt"),
});

export type UserSettings = typeof userSettings.$inferSelect;
export type InsertUserSettings = typeof userSettings.$inferInsert;
