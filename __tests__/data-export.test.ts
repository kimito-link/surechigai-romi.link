import { describe, it, expect } from "vitest";
import {
  DATA_EXPORT_SCHEMA_VERSION,
  buildDataExportFile,
  dataExportFilename,
  toExportedLocation,
  toExportedVisitedArea,
} from "../modules/encounter/core/data-export";

describe("生データ書き出し", () => {
  const loc = toExportedLocation({
    id: 7,
    lat: 35.6895123,
    lng: 139.6917456,
    accuracyM: 12.5,
    prefecture: "東京都",
    municipality: "新宿区",
    address: "西新宿2-8-1",
    placeName: null,
    note: "メモ",
    visibility: "public",
    source: "checkin",
    recordedAt: new Date("2026-12-05T01:02:03Z"),
  });

  it("座標を丸めずにそのまま出す", () => {
    expect(loc.lat).toBe(35.6895123);
    expect(loc.lng).toBe(139.6917456);
    expect(loc.address).toBe("西新宿2-8-1");
    expect(loc.recordedAt).toBe("2026-12-05T01:02:03.000Z");
  });

  it("版と注意書きを付ける", () => {
    const area = toExportedVisitedArea({
      prefecture: "東京都",
      municipality: "新宿区",
      firstVisitedAt: "2026-01-01T00:00:00Z",
      lastVisitedAt: "2026-12-01T00:00:00Z",
      visitCount: 3,
    });
    const file = buildDataExportFile(new Date("2026-12-05T00:00:00Z"), [loc], [area]);
    expect(file.schemaVersion).toBe(DATA_EXPORT_SCHEMA_VERSION);
    expect(file.locations).toHaveLength(1);
    expect(file.visitedAreas[0].visitCount).toBe(3);
    expect(file.note).toContain("正確な場所");
  });

  it("ファイル名は日本時間の日付", () => {
    expect(dataExportFilename(new Date("2026-12-05T15:30:00Z"))).toBe("surechigai-footprints-20261206.json");
  });

  it("壊れた日付は空文字にする", () => {
    expect(toExportedVisitedArea({ prefecture: null, municipality: null, firstVisitedAt: "x", lastVisitedAt: "x", visitCount: 1 }).firstVisitedAt).toBe("");
  });
});
