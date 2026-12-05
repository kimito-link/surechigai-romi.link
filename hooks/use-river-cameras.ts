/**
 * hooks/use-river-cameras.ts
 *
 * 地図の中心の近くにある河川カメラ（国交省「川の防災情報」）を最大40台取る。
 * データは api/river-cameras.ts（同梱データを近い順に並べるだけ。river.go.jp には問い合わせない）。
 *
 * ★位置を新しく取らない: 地図が既に持っている中心座標だけを使う。
 * ★座標は約1kmに丸めてから問い合わせる（API 側でも丸める。CDN キャッシュがまとまり、正確な位置も送らない）。
 * ★取れなければ空配列（fail-silent）。地図にピンが出ないだけで、他の表示は変わらない。
 */
// ★ストア版（ネイティブ）では相対パス "/api/..." が届かないので getApiBaseUrl() を前に付ける
import { getApiBaseUrl } from "@/lib/api/config";
import { useEffect, useMemo, useState } from "react";
import { roundForRiverCameras, withDistanceFrom, type RiverCameraNear } from "@/lib/live-camera/river-camera";

const EMPTY: RiverCameraNear[] = [];

/** 同じ場所を続けて開いたときに再取得しないための簡易キャッシュ */
const cache = new Map<string, RiverCameraNear[]>();

export function useRiverCameras(center: { lat: number; lng: number } | null | undefined): RiverCameraNear[] {
  const lat = center && Number.isFinite(center.lat) ? roundForRiverCameras(center.lat) : null;
  const lng = center && Number.isFinite(center.lng) ? roundForRiverCameras(center.lng) : null;
  const [cameras, setCameras] = useState<RiverCameraNear[]>(EMPTY);

  useEffect(() => {
    if (lat === null || lng === null) {
      setCameras(EMPTY);
      return;
    }
    const key = `${lat},${lng}`;
    const cached = cache.get(key);
    if (cached) {
      setCameras(cached);
      return;
    }

    // 画面から離れた後に setState しないためのフラグ
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/river-cameras?lat=${lat}&lng=${lng}`);
        const data = (await res.json()) as { ok: true; cameras: RiverCameraNear[] } | { ok: false };
        const next = data.ok && Array.isArray(data.cameras) ? data.cameras : EMPTY;
        cache.set(key, next);
        if (alive) setCameras(next);
      } catch {
        if (alive) setCameras(EMPTY);
      }
    })();
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  // 距離は地図の本当の中心から測り直す（API の距離は丸めた地点から）
  const exactLat = center?.lat;
  const exactLng = center?.lng;
  return useMemo(
    () =>
      cameras.length > 0 && Number.isFinite(exactLat) && Number.isFinite(exactLng)
        ? withDistanceFrom(cameras, { lat: exactLat as number, lng: exactLng as number })
        : cameras,
    [cameras, exactLat, exactLng],
  );
}
