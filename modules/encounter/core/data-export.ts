/**
 * 自分の足あとの生データ書き出し（JSON）。無料（docs/ENTITLEMENTS.md、2026-12-05 課金会議）。
 *
 * 「解約しても・退会しても、自分の足あとは持ち出せる」を約束するための口で、
 * 個人情報保護法の開示請求（電磁的記録での提供）に応える手段にもなる。
 * 形式は schemaVersion で版を付け、変えるときは版を上げて docs に書く（後方互換を壊さない）。
 */
export const DATA_EXPORT_SCHEMA_VERSION = 1 as const;

/** 1回の呼び出しで返す足あとの上限。Vercel のレスポンスを数MB以内に収めるため */
export const DATA_EXPORT_PAGE_SIZE = 2000;

export type ExportedLocation = {
  id: number;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  prefecture: string | null;
  municipality: string | null;
  address: string | null;
  placeName: string | null;
  note: string | null;
  visibility: string | null;
  source: string | null;
  recordedAt: string;
};

export type ExportedVisitedArea = {
  prefecture: string | null;
  municipality: string | null;
  firstVisitedAt: string;
  lastVisitedAt: string;
  visitCount: number;
};

export type DataExportFile = {
  schemaVersion: typeof DATA_EXPORT_SCHEMA_VERSION;
  app: "surechigai.kimito.link";
  exportedAt: string;
  note: string;
  locations: ExportedLocation[];
  visitedAreas: ExportedVisitedArea[];
};

function iso(v: Date | string | null | undefined): string {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function toExportedLocation(row: {
  id: number;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  prefecture: string | null;
  municipality: string | null;
  address: string | null;
  placeName: string | null;
  note: string | null;
  visibility: string | null;
  source: string | null;
  recordedAt: Date | string;
}): ExportedLocation {
  return {
    id: row.id,
    lat: row.lat,
    lng: row.lng,
    accuracyM: row.accuracyM,
    prefecture: row.prefecture,
    municipality: row.municipality,
    address: row.address,
    placeName: row.placeName,
    note: row.note,
    visibility: row.visibility,
    source: row.source,
    recordedAt: iso(row.recordedAt),
  };
}

export function toExportedVisitedArea(row: {
  prefecture: string | null;
  municipality: string | null;
  firstVisitedAt: Date | string;
  lastVisitedAt: Date | string;
  visitCount: number;
}): ExportedVisitedArea {
  return {
    prefecture: row.prefecture,
    municipality: row.municipality,
    firstVisitedAt: iso(row.firstVisitedAt),
    lastVisitedAt: iso(row.lastVisitedAt),
    visitCount: row.visitCount,
  };
}

/** 全ページを1つのファイルにまとめる */
export function buildDataExportFile(
  exportedAt: Date,
  locations: ExportedLocation[],
  visitedAreas: ExportedVisitedArea[],
): DataExportFile {
  return {
    schemaVersion: DATA_EXPORT_SCHEMA_VERSION,
    app: "surechigai.kimito.link",
    exportedAt: exportedAt.toISOString(),
    note: "正確な場所（自宅らしき場所を含む）が入っています。共有するときは気をつけてください。",
    locations,
    visitedAreas,
  };
}

/** ダウンロード時のファイル名（日本時間の日付） */
export function dataExportFilename(now: Date): string {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
  return `surechigai-footprints-${jst}.json`;
}
