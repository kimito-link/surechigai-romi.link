/**
 * lib/live-camera/river-camera.ts
 *
 * 国交省「川の防災情報」の河川カメラを地図に出すための、データに依存しない部品（純粋関数と型）。
 * 画面（hooks / components）と API（api/river-cameras.ts）の両方から読む。
 *
 * ★このファイルはカメラ一覧（river-cameras-data.ts・約1MB）を import しない。
 *   一覧はサーバー（API）だけが読む。画面側の束に入れないため。
 *
 * 権利の扱い（docs/live-camera-map-research.md）:
 *   - 国（地方整備局・開発建設部・河川事務所等）のカメラ画像は出典つきで表示してよい（政府標準利用規約2.0）。
 *   - 自治体・水資源機構等のカメラ画像は管理者の許諾が要る → 画像は出さず、川の防災情報へのリンクだけ。
 *   - 判定に迷うものは「国ではない」に倒す（画像を出さない側が安全）。
 */

export type RiverCameraKind = "cctv" | "simple";

export interface RiverCamera {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** cctv = CCTV カメラ / simple = 簡易型河川監視カメラ */
  kind: RiverCameraKind;
  /** 管理者が国か（true のときだけ画像を表示してよい） */
  national: boolean;
  river: string | null;
  municipality: string | null;
  prefecture: string | null;
  ownCd: string;
  sysCamId: string;
}

export interface RiverCameraNear extends RiverCamera {
  /** 問い合わせ地点からの距離（メートル、整数） */
  distanceM: number;
}

export const RIVER_SITE = "https://www.river.go.jp";
export const RIVER_CAMERA_IMAGE_BASE = "https://cam.river.go.jp/cam/now";
/** 地図のピン（名前・座標を加工して表示）に添える出典（利用ルール 2.1 の記載例どおり） */
/** 地図の隅に出す短い版（詳しい出典はカメラのシートに出す） */
export const RIVER_MAP_ATTRIBUTION_SHORT = "カメラ位置：国土交通省 川の防災情報を加工して作成";
export const RIVER_MAP_ATTRIBUTION = "国土交通省 川の防災情報ホームページ（https://www.river.go.jp/）を加工して作成";

/** API が返す最大件数 */
export const RIVER_CAMERA_LIMIT = 40;

// ---------------------------------------------------------------------------
// 管理者が国かどうか
// ---------------------------------------------------------------------------

/** 国の出先機関の名前の終わり方（2026-12-02 取得の 258 種の管理者名を見て決めた） */
const NATIONAL_SUFFIX =
  /(開発建設部|河川国道事務所|砂防国道事務所|国道事務所|河川事務所|工事事務所|整備局|ダム統合管理事務所|ダム管理所|ダム管理支所|砂防事務所)$/;

/** 名前が国の出先機関に似ていても国ではないもの */
const NOT_NATIONAL_PREFIX = [
  /^水資源機構/, // 独立行政法人（国以外＝第三者）
  /^(北海道|東京都|京都府|大阪府|\S{2,3}県)[\s　]/, // 「奈良県　天理ダム管理所」のような県営ダム
];

/**
 * カメラの管理者名（川の防災情報の ownName）から、国が管理するカメラかを判定する。
 * 例: 「千曲川河川事務所」「札幌開発建設部」「蓮ダム管理所」→ true
 *     「長野県建設部河川課」「加東土木事務所」「宇都宮市」「水資源機構　高山ダム管理所」→ false
 */
export function isNationalOwner(owner: string | null | undefined): boolean {
  if (!owner) return false;
  const name = owner.trim();
  if (NOT_NATIONAL_PREFIX.some((re) => re.test(name))) return false;
  return NATIONAL_SUFFIX.test(name);
}

// ---------------------------------------------------------------------------
// URL を組み立てる
// ---------------------------------------------------------------------------

/** 川の防災情報の、そのカメラのページ（人が見る用）。内蔵ブラウザで該当カメラが開くことを確認済み。 */
export function buildRiverSourcePage(cam: Pick<RiverCamera, "id" | "kind" | "ownCd" | "sysCamId">): string {
  const itmkndCd = cam.kind === "cctv" ? 100 : 200;
  const q = new URLSearchParams({
    zm: "15",
    itmkndCd: String(itmkndCd),
    scamId: cam.id,
    ownCd: cam.ownCd,
    sysCamId: cam.sysCamId,
  });
  return `${RIVER_SITE}/kawabou/pc/tm?${q.toString()}`;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

/**
 * 現在の画像の URL。画像は約5分ごとに更新されるので、5分刻みの値を付けて古い画像の使い回しを避ける。
 * （同じ5分の間は同じ URL＝ブラウザのキャッシュが効く）
 */
export function riverCameraImageUrl(id: string, nowMs: number = Date.now()): string {
  return `${RIVER_CAMERA_IMAGE_BASE}/${encodeURIComponent(id)}.jpg?t=${Math.floor(nowMs / FIVE_MINUTES_MS)}`;
}

/** 画像の近くに出す出典（利用ルール 2.1 の記載例どおり、該当ページの URL を添える） */
export function riverImageAttribution(cam: Pick<RiverCamera, "id" | "kind" | "ownCd" | "sysCamId">): string {
  return `出典：国土交通省 川の防災情報ホームページ（${buildRiverSourcePage(cam)}）`;
}

// ---------------------------------------------------------------------------
// 近い順に並べる
// ---------------------------------------------------------------------------

/** 約1km（緯度0.01度≒1.1km）に丸める。CDN キャッシュをまとめ、正確な位置を残さないため。 */
export function roundForRiverCameras(v: number): number {
  return Math.round(v * 100) / 100;
}

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 近い順に limit 件。同じ距離は id 順（結果を毎回同じにする）。 */
export function nearestRiverCameras(
  list: readonly RiverCamera[],
  lat: number,
  lng: number,
  limit: number = RIVER_CAMERA_LIMIT,
): RiverCameraNear[] {
  if (limit <= 0) return [];
  return list
    .map((c) => ({ ...c, distanceM: Math.round(distanceMeters(lat, lng, c.lat, c.lng)) }))
    .sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/**
 * API は約1kmに丸めた地点からの距離を返すので、画面では地図の本当の中心から測り直して並べ直す。
 * （丸めたままだと、目の前のカメラが「地図の中心から 500m」と出る。2026-12-03 実画面で確認）
 */
export function withDistanceFrom<T extends RiverCamera>(
  cameras: readonly T[],
  center: { lat: number; lng: number },
): (T & { distanceM: number })[] {
  return cameras
    .map((c) => ({ ...c, distanceM: Math.round(distanceMeters(center.lat, center.lng, c.lat, c.lng)) }))
    .sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id));
}

/** 「1.2km」「850m」 */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)}m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)}km`;
}

/**
 * 地図の右上の札の文言。
 * 初期ズーム（18）では画面の幅が数百mしかなく、近い40台の多くは画面の外になる。
 * 画面内にピンが1本以上あれば「ライブカメラ N台」、1本もなければ最寄りの距離を出す
 * （「40台」とだけ出てピンが見えない、を作らない）。カメラが無ければ null。
 */
export function riverCameraChipLabel(
  cameras: readonly Pick<RiverCameraNear, "distanceM">[],
  visibleCount: number,
): string | null {
  if (cameras.length === 0) return null;
  if (visibleCount > 0) return `ライブカメラ ${visibleCount}台`;
  const nearest = Math.min(...cameras.map((c) => c.distanceM));
  return `最寄りのライブカメラ ${formatDistance(nearest)}`;
}

/** 札を押したときに開く、いちばん近いカメラ（同じ距離は id 順） */
export function nearestOf<T extends Pick<RiverCameraNear, "id" | "distanceM">>(cameras: readonly T[]): T | null {
  let best: T | null = null;
  for (const c of cameras) {
    if (!best || c.distanceM < best.distanceM || (c.distanceM === best.distanceM && c.id < best.id)) best = c;
  }
  return best;
}

// ---------------------------------------------------------------------------
// 軽量データ（タブ区切り）の読み書き
// ---------------------------------------------------------------------------

/**
 * 1行1台・タブ区切り。列順:
 *   id, name, lat, lng, kind(c|s), national(1|0), river, municipality, prefecture, ownCd, sysCamId
 * 空の値は空文字。scripts/build-river-cameras-lite.mjs が書き、API が読む。
 */
export function encodeRiverCameraRow(c: RiverCamera): string {
  const clean = (v: string | null) => (v ?? "").replace(/[\t\n\r]/g, " ");
  return [
    c.id,
    clean(c.name),
    String(c.lat),
    String(c.lng),
    c.kind === "cctv" ? "c" : "s",
    c.national ? "1" : "0",
    clean(c.river),
    clean(c.municipality),
    clean(c.prefecture),
    c.ownCd,
    c.sysCamId,
  ].join("\t");
}

export function decodeRiverCameras(compact: string): RiverCamera[] {
  const out: RiverCamera[] = [];
  for (const line of compact.split("\n")) {
    if (!line) continue;
    const f = line.split("\t");
    if (f.length !== 11) continue;
    const lat = Number(f[2]);
    const lng = Number(f[3]);
    if (!f[0] || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({
      id: f[0],
      name: f[1],
      lat,
      lng,
      kind: f[4] === "c" ? "cctv" : "simple",
      national: f[5] === "1",
      river: f[6] || null,
      municipality: f[7] || null,
      prefecture: f[8] || null,
      ownCd: f[9],
      sysCamId: f[10],
    });
  }
  return out;
}

/** 地図の中での四角い範囲（onLayout の値そのまま） */
export type MapRect = { x: number; y: number; width: number; height: number };

/** 中心 center・半径 half の正方形が rect にかかるか（辺が接するだけなら false） */
export function boxOverlapsRect(
  center: { x: number; y: number },
  half: number,
  rect: MapRect | null | undefined,
): boolean {
  if (!rect) return false;
  return (
    center.x + half > rect.x &&
    center.x - half < rect.x + rect.width &&
    center.y + half > rect.y &&
    center.y - half < rect.y + rect.height
  );
}
