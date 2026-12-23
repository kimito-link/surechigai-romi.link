/**
 * 忘れ物さがし（2026-12-23 りんくさん）。
 *
 * きっかけ: 駅で忘れ物をし、どこへ行ったかを記憶でたどって見つかった（荷物の GPS タグは電池切れ）。
 * アプリがその「記憶をたどる」を手伝う。今日の足あとを新しい順に並べ、「ここは見た」で1か所ずつ消していく。
 * GPS タグが切れていても、チェックインした場所は残っている。
 *
 * ★場所は正確に出す（CLAUDE.md 設計原則1）。戻って探すための機能なので丸めない。
 * ★「ここで落としました」の X 下書きは、いつもの地図カード（/s/<id>、CLAUDE.md 0.7）。本文だけ変える。
 *   拾った人に直接受け渡しを頼むと、なりすましで受け取られるおそれがあるので、本文は
 *   「駅か交番に届けてください」とする（アプリ内で連絡を取り合う仕組みは作らない＝DM 禁止の方針）。
 * ★サーバーには何も足さない。「見た」の印は端末の中だけ（lib/lost-item-seen.ts）。
 */

/** 探す範囲。「今日」は日本時間の0時から */
export const LOST_SEARCH_RANGES = ["today", "48h", "7d"] as const;
export type LostSearchRange = (typeof LOST_SEARCH_RANGES)[number];

export const LOST_SEARCH_RANGE_LABEL: Record<LostSearchRange, string> = {
  today: "今日",
  "48h": "きのうから",
  "7d": "1週間",
};

const HOUR_MS = 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * HOUR_MS;

/** 日本時間の今日0時（UTC のミリ秒） */
export function jstStartOfDay(now: number): number {
  const jst = now + JST_OFFSET_MS;
  return jst - (((jst % (24 * HOUR_MS)) + 24 * HOUR_MS) % (24 * HOUR_MS)) - JST_OFFSET_MS;
}

export function lostSearchSince(range: LostSearchRange, now: number): number {
  switch (range) {
    case "today":
      return jstStartOfDay(now);
    case "48h":
      return now - 48 * HOUR_MS;
    case "7d":
      return now - 7 * 24 * HOUR_MS;
  }
}

export type LostFootprint = {
  id: number;
  lat: number;
  lng: number;
  recordedAt: Date | string;
};

/**
 * 範囲内の足あとを新しい順に。未来の時刻（端末の時計ずれ）も残す（消すと探す場所が減る）。
 */
export function pickLostCandidates<T extends LostFootprint>(
  footprints: readonly T[],
  range: LostSearchRange,
  now: number,
): T[] {
  const since = lostSearchSince(range, now);
  return footprints
    .filter((f) => {
      const t = new Date(f.recordedAt).getTime();
      return Number.isFinite(t) && t >= since;
    })
    .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
}

/** この時間より足あとが空いていたら「この間は記録がありません」と知らせる */
export const LOST_GAP_MS = 90 * 60 * 1000;

/**
 * 新しい順の並びで、i 番目と i+1 番目（ひとつ前の足あと）の間が空いているか。
 * 空いた時間（ミリ秒）を返す。空いていなければ null。
 */
export function gapBeforeOlder(
  sortedNewestFirst: readonly LostFootprint[],
  index: number,
): number | null {
  const cur = sortedNewestFirst[index];
  const older = sortedNewestFirst[index + 1];
  if (!cur || !older) return null;
  const gap = new Date(cur.recordedAt).getTime() - new Date(older.recordedAt).getTime();
  return Number.isFinite(gap) && gap >= LOST_GAP_MS ? gap : null;
}

/** 「1時間30分」「2時間」「45分」 */
export function durationLabel(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** 「14:05」（日本時間）。今日でなければ「12/22 14:05」 */
export function lostTimeLabel(recordedAt: Date | string, now: number): string {
  const t = new Date(recordedAt).getTime();
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + JST_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  if (t >= jstStartOfDay(now)) return `${hh}:${mm}`;
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${hh}:${mm}`;
}

export const LOST_HASHTAG = "すれ違ひ忘れ物";

/**
 * 「ここで落としました」の本文。
 * 例:「千代田区で忘れ物をしました🙏 見かけた方は、近くの駅か交番に届けてもらえると助かります。」
 * ★最後を「落とした物：」で止めて、何を落としたかを書き足しやすくする（グルメ・渋滞と同じ形）。
 */
export function buildLostShareText(areaLabel?: string | null): { text: string; hashtags: string[] } {
  const where = areaLabel ? `${areaLabel}で` : "このあたりで";
  return {
    text: `${where}忘れ物をしました🙏\n見かけた方は、近くの駅か交番に届けてもらえると助かります。\n落とした物：`,
    hashtags: [LOST_HASHTAG, "君斗りんくのすれ違ひ通信"],
  };
}

/** その場所のまわりの交番・駅を地図アプリで探す URL（Google マップの検索。キー不要） */
export function nearbySearchUrl(query: "交番" | "駅", lat: number, lng: number): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat.toFixed(6)},${lng.toFixed(6)},16z`;
}

/** その場所への道順（Google マップ） */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** 警察庁「落とし物の届出・検索」（各都道府県警察の公表・オンライン遺失届への入口）。2026-12-23 に 200 を確認 */
export const POLICE_LOST_FOUND_URL =
  "https://www.npa.go.jp/bureau/soumu/ishitsubutsu/ishitsu-todokedekensaku.html";
