/**
 * イベント当日の「会場のいま」画面（app/events.tsx）の純関数。
 * DB や React を import しない（テストから直接呼ぶ）。
 */
import { parseCoordinateInput } from "../../../lib/parse-coordinate-input.js";

/**
 * 集まりの説明文から会場の正確な座標を取り出す。
 *
 * events テーブルに座標の列は無い（作成時の resolveOfflineLocation は県と会場名だけ保存する）。
 * そこで運営が説明文に書いた次のどちらかの行だけを読む:
 *   - `座標: 35.6298, 139.7942`（「会場の座標」「会場」も可。区切りは : か ：）
 *   - Google マップの URL（@lat,lng や ?q=lat,lng を含むもの）
 * 本文中の任意の数字の組（「12, 3」等）を座標と誤読しないよう、行の形で絞る。
 * 座標は丸めない（会場の正確な場所を出すのが価値）。
 */
export function extractVenueCoordinates(
  description: string | null | undefined,
): { lat: number; lng: number } | null {
  if (!description) return null;
  for (const raw of description.split(/\r?\n/)) {
    const line = raw.trim();
    const labeled = /^(?:会場の座標|座標|会場)\s*[:：]\s*(.+)$/.exec(line);
    if (labeled) {
      const parsed = parseCoordinateInput(labeled[1]);
      if (parsed) return parsed;
      continue;
    }
    const url = /https?:\/\/\S*(?:google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\S*/i.exec(line);
    if (url) {
      const parsed = parseCoordinateInput(url[0]);
      if (parsed) return parsed;
    }
  }
  return null;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

function jstParts(value: Date | string) {
  const d = new Date(new Date(value).getTime() + 9 * 60 * 60 * 1000);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    wd: WEEKDAYS[d.getUTCDay()],
    hh: String(d.getUTCHours()).padStart(2, "0"),
    mm: String(d.getUTCMinutes()).padStart(2, "0"),
  };
}

/**
 * 日本時間の日程表記。端末のタイムゾーンに左右されない（海外から見ても会場の時刻で出す）。
 * 例: 同日 "12/29(火) 10:00〜16:00"、複数日 "12/29(火) 10:00〜12/31(木) 16:00"。
 */
export function formatEventWhenJst(startAt: Date | string, endAt: Date | string | null | undefined): string {
  const s = jstParts(startAt);
  const head = `${s.m}/${s.day}(${s.wd}) ${s.hh}:${s.mm}`;
  if (!endAt) return `${head}〜`;
  const e = jstParts(endAt);
  const sameDay = s.y === e.y && s.m === e.m && s.day === e.day;
  return sameDay ? `${head}〜${e.hh}:${e.mm}` : `${head}〜${e.m}/${e.day}(${e.wd}) ${e.hh}:${e.mm}`;
}

/** 「いまここにいる」を押せるか。ライブ中だけ（予定の段階で会場にいるとは言えない）。 */
export function canJoinNow(event: { status: string }): boolean {
  return event.status === "live";
}

/**
 * 集まりの通報用 mailto。アプリ内の通報（reports）はすれ違い1件に紐づく作りなので、
 * 集まりは運営宛メールで受ける（ゲストも送れる）。件名に集まりの id を入れて特定できるようにする。
 */
export function buildEventReportMailto(email: string, event: { id: number; title: string }): string {
  const subject = `集まりの通報 #${event.id}`;
  const body = [
    `集まり: ${event.title}（#${event.id}）`,
    "",
    "通報の理由（なりすまし・迷惑行為・危険など）:",
    "",
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** ライブ中の一覧と予定の一覧を、同じ集まりが二重に出ないように並べる（ライブ中が先）。 */
export function mergeLiveAndUpcoming<T extends { id: number }>(live: readonly T[], upcoming: readonly T[]): T[] {
  const seen = new Set(live.map((e) => e.id));
  return [...live, ...upcoming.filter((e) => !seen.has(e.id))];
}
