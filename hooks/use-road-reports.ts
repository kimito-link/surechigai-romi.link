/**
 * hooks/use-road-reports.ts
 *
 * 地図の中心から50km以内・直近3時間の「道の状況」（渋滞・通行止めなど）を取る（2026-12-20）。
 * データは roadReport.recent（modules/encounter/api/road-report.ts）。
 *
 * ★中心は約1kmに丸めてから問い合わせる（地図を少し動かすたびに取り直さない。範囲は50kmなので誤差は無視できる）。
 * ★2分ごとに取り直す（渋滞は刻々と変わる）。取れなければ空配列で、地図にピンが出ないだけ。
 */
import { trpc } from "@/lib/trpc";
import type { RoadReportMarker } from "@/modules/encounter/core/road-report";

const EMPTY: RoadReportMarker[] = [];

function round1km(v: number): number {
  return Math.round(v * 100) / 100;
}

export function useRoadReports(center: { lat: number; lng: number } | null | undefined): RoadReportMarker[] {
  const ok = !!center && Number.isFinite(center.lat) && Number.isFinite(center.lng);
  const query = trpc.roadReport.recent.useQuery(
    { lat: ok ? round1km(center!.lat) : 0, lng: ok ? round1km(center!.lng) : 0 },
    { enabled: ok, refetchInterval: 2 * 60_000, staleTime: 60_000, retry: false },
  );
  return query.data ?? EMPTY;
}
