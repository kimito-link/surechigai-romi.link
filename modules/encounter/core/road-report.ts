/**
 * modules/encounter/core/road-report.ts
 *
 * 道の状況（雪道の渋滞・通行止めなど）をみんなでシェアする機能の共通定義（2026-12-20 りんくさん）。
 * サーバー（modules/encounter/api/road-report.ts）と画面（チェックイン完了の欄・地図のピン）の両方から使う。
 *
 * きっかけ: 雪道で渋滞し、Threads で「渋滞 帰れない」「それどこですか？」が話題になった。
 * 「それどこ？」に答えるため、場所は正確な座標のまま出す（CLAUDE.md 設計原則1・ディレクティブ 0.7）。
 *
 * ★地図に出すのは直近3時間だけ。記録そのものは消さない（足あとと同じく永続）。
 * ★X の共有カードはいつもの地図カード（/s/<id>）。本文だけ道の状況向けにする（グルメ欄 #157 と同じ）。
 */

/** 道の状況の種類。並び順はチェックイン画面のボタンの順 */
export const ROAD_REPORT_KINDS = ["jam", "closed", "icy", "stuck", "clear"] as const;
export type RoadReportKind = (typeof ROAD_REPORT_KINDS)[number];

type KindInfo = {
  /** ボタン・ピンの説明に出す短い名前 */
  label: string;
  /** X の下書き本文に入れる絵文字 */
  emoji: string;
  /** X の下書き本文（「〇〇で」の後ろ） */
  sentence: string;
};

export const ROAD_REPORT_KIND_INFO: Record<RoadReportKind, KindInfo> = {
  jam: { label: "渋滞", emoji: "🚗", sentence: "渋滞してるよ" },
  closed: { label: "通行止め", emoji: "⛔", sentence: "通行止めになってるよ" },
  icy: { label: "凍結・スリップ", emoji: "🧊", sentence: "路面が凍ってて滑るよ" },
  stuck: { label: "立ち往生", emoji: "🆘", sentence: "立ち往生してる車がいるよ" },
  clear: { label: "流れてる", emoji: "✅", sentence: "いまは流れてるよ" },
};

export function isRoadReportKind(v: unknown): v is RoadReportKind {
  return typeof v === "string" && (ROAD_REPORT_KINDS as readonly string[]).includes(v);
}

/** 地図に出す期間（直近3時間） */
export const ROAD_REPORT_WINDOW_MS = 3 * 60 * 60 * 1000;

/**
 * 報告できるのは、チェックインしてからこの時間までの足あとだけ。
 * 何時間も前の足あとに「いま渋滞」を付けると、地図の「〇分前」が嘘になるため。
 */
export const ROAD_REPORT_MAX_LOCATION_AGE_MS = 60 * 60 * 1000;

/** 地図の中心からこの距離までの報告を返す（雪道の渋滞は数十km続くことがある） */
export const ROAD_REPORT_RADIUS_KM = 50;

/** 1回に返す最大件数 */
export const ROAD_REPORT_LIMIT = 200;

/** X でみんなの道の状況を探すときのハッシュタグ */
export const ROAD_HASHTAG = "すれ違ひ渋滞";

/**
 * X の下書きの本文とハッシュタグ。
 * 例:「長岡市で渋滞してるよ🚗」#すれ違ひ渋滞 #君斗りんくのすれ違ひ通信
 * ★最後を「状況：」で止めて、何km・どっち向きか等を書き足しやすくする。
 */
export function buildRoadShareText(
  kind: RoadReportKind,
  areaLabel?: string | null,
): { text: string; hashtags: string[] } {
  const info = ROAD_REPORT_KIND_INFO[kind];
  const where = areaLabel ? `${areaLabel}で` : "ここで";
  return {
    text: `${where}${info.sentence}${info.emoji}\n状況：`,
    hashtags: [ROAD_HASHTAG, "君斗りんくのすれ違ひ通信"],
  };
}

/** X でみんなの道の状況を探す URL（ハッシュタグ＋地名、新しい順）。トイレ（#すれ違ひトイレ）と同じ形 */
export function roadXSearchUrl(placeLabel?: string | null): string {
  const q = placeLabel ? `#${ROAD_HASHTAG} ${placeLabel}` : `#${ROAD_HASHTAG}`;
  return `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
}

/** 経過時間の表示。「たったいま」「12分前」「2時間5分前」 */
export function roadReportAgeLabel(reportedAt: Date | string | number, now = Date.now()): string {
  const t = new Date(reportedAt).getTime();
  if (!Number.isFinite(t)) return "";
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return "たったいま";
  if (min < 60) return `${min}分前`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}時間前` : `${h}時間${m}分前`;
}

/** 古い報告ほど薄く出す（たったいま 1.0 → 3時間前 0.4）。期間外は 0 */
export function roadReportOpacity(reportedAt: Date | string | number, now = Date.now()): number {
  const age = now - new Date(reportedAt).getTime();
  if (!Number.isFinite(age) || age > ROAD_REPORT_WINDOW_MS) return 0;
  const ratio = Math.max(0, age) / ROAD_REPORT_WINDOW_MS;
  return Math.round((1 - ratio * 0.6) * 100) / 100;
}

/**
 * 2点間の距離(km)。ハバーサイン。
 * ★modules/encounter/core/geo.ts の haversineMeters と同じ式の意図的な複製（KEEP_SEPARATE）。
 *   geo.ts は h3-js を読み込むため、画面（ピン・札）から使うこのファイルが import すると
 *   クライアントの bundle に h3-js が入る。Decision Receipt: .decision-receipts.json 参照。
 */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 中心から radiusKm の範囲を囲む緯度経度の四角（DB で先に絞る用。最後は distanceKm で円に削る）。
 */
export function boundingBox(
  center: { lat: number; lng: number },
  radiusKm: number,
): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
  const dLat = radiusKm / 111.32;
  const cos = Math.max(0.01, Math.cos((center.lat * Math.PI) / 180));
  const dLng = radiusKm / (111.32 * cos);
  return {
    minLat: center.lat - dLat,
    maxLat: center.lat + dLat,
    minLng: center.lng - dLng,
    maxLng: center.lng + dLng,
  };
}

/** 地図に出す1件（API の返り値） */
export type RoadReportMarker = {
  id: number;
  kind: RoadReportKind;
  lat: number;
  lng: number;
  place: string | null;
  /** ISO 文字列 */
  reportedAt: string;
  isSelf: boolean;
};

/** DB の行 → 地図に出す形。ブロック相手・円の外・不明な種類を落とす（テスト用に切り出し） */
export function pickRoadReportMarkers(
  rows: {
    id: number;
    userId: number;
    kind: string;
    lat: number;
    lng: number;
    place: string | null;
    reportedAt: Date;
  }[],
  center: { lat: number; lng: number },
  blocked: Set<number>,
  /** 見ている人。ゲスト（/road を未ログインで開いた人）は null で、isSelf はいつも false */
  viewerId: number | null,
): RoadReportMarker[] {
  const out: RoadReportMarker[] = [];
  for (const r of rows) {
    if (blocked.has(r.userId)) continue;
    if (!isRoadReportKind(r.kind)) continue;
    if (distanceKm(center, r) > ROAD_REPORT_RADIUS_KM) continue;
    out.push({
      id: r.id,
      kind: r.kind,
      lat: r.lat,
      lng: r.lng,
      place: r.place,
      reportedAt: new Date(r.reportedAt).toISOString(),
      isSelf: viewerId != null && r.userId === viewerId,
    });
    if (out.length >= ROAD_REPORT_LIMIT) break;
  }
  return out;
}
