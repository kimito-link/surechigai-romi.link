/**
 * lib/road-public.ts — 公開ページ /road（道の状況・直近3時間）の純関数（2026-12-22）。
 *
 * 画面（components/road/road-public-screen.tsx）から使う。React / RN を import しない（vitest で直接試す）。
 *
 * ★場所は丸めない。URL の ?lat=&lng= も、通報メールに入れる座標も、受け取った値のまま使う。
 */
import { FUNNEL_ENTRIES, type FunnelEntry } from "@/modules/encounter/core/funnel";
import { ROAD_REPORT_KIND_INFO, type RoadReportMarker } from "@/modules/encounter/core/road-report";

/** 現在地が取れないときに最初に見せる場所（東京駅）。「東京駅のまわり」と明示して出す */
export const ROAD_DEFAULT_CENTER = { lat: 35.681236, lng: 139.767125, label: "東京駅" } as const;

export type RoadCenter = { lat: number; lng: number; label: string };

function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/**
 * URL の ?lat=&lng=（X の投稿などから特定の場所を開く用）。無い・壊れている・範囲外なら null。
 */
export function parseRoadCenterParams(params: {
  lat?: string | string[];
  lng?: string | string[];
}): { lat: number; lng: number } | null {
  const latRaw = firstParam(params.lat);
  const lngRaw = firstParam(params.lng);
  if (!latRaw || !lngRaw) return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** ?from= を課金ファネルの入口に。許可リスト外・無しは undefined（＝サーバーで "none"） */
export function roadViewEntry(from: string | string[] | undefined): FunnelEntry | undefined {
  const v = firstParam(from);
  return v && (FUNNEL_ENTRIES as readonly string[]).includes(v) ? (v as FunnelEntry) : undefined;
}

/**
 * 1件ごとの「通報」メール（mailto:）。運営が報告を特定できるよう、報告の番号・種類・正確な座標・時刻を入れる。
 * ★API は報告者を返さないので、アプリ内の safety.report（相手の userId が要る）には繋げられない。
 *   運営の受付（app/support.tsx と同じ連絡先）に報告番号つきで届け、運営が報告者を引く。
 */
export function roadReportMailto(email: string, report: RoadReportMarker): string {
  const info = ROAD_REPORT_KIND_INFO[report.kind];
  const subject = `道の状況の通報（報告番号 ${report.id}）`;
  const body = [
    "次の道の状況の報告について通報します。",
    `報告番号: ${report.id}`,
    `種類: ${info.label}`,
    `場所: ${report.place ?? "（地名なし）"}`,
    `座標: ${report.lat}, ${report.lng}`,
    `報告時刻: ${report.reportedAt}`,
    "",
    "通報の理由:",
    "",
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** 新しい順（API の並びが崩れていても画面のリストは新しい順で出す） */
export function sortRoadReportsNewest(reports: readonly RoadReportMarker[]): RoadReportMarker[] {
  return [...reports].sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt));
}
