/**
 * hooks/use-nearby-ride.ts
 *
 * チェックインした場所の「この近くの乗りもの・トイレ」を取る（/api/nearby-ride 経由）。
 * 返り値: 読み込み中は "loading"、失敗は "error"、取れたら結果。
 * 画面側は失敗でも見出しと「地図で全部見る」を残す（機能があることを見せる）。
 * ★ストア版（ネイティブ）では相対パス "/api/..." が届かないので、getApiBaseUrl() を前に付ける
 *   （Web の本番は "" ＝同じオリジン、ネイティブは https://surechigai.kimito.link）。
 */
import { useEffect, useState } from "react";
import { roundForNearby, type NearbyRideResult } from "@/lib/nearby-ride/types";
import { getApiBaseUrl } from "@/lib/api/config";

export function useNearbyRide(
  lat: number | null | undefined,
  lng: number | null | undefined,
): NearbyRideResult | "loading" | "error" {
  const [result, setResult] = useState<NearbyRideResult | "loading" | "error">("loading");

  useEffect(() => {
    if (lat == null || lng == null) {
      setResult("loading");
      return;
    }
    setResult("loading");
    let alive = true;
    const params = new URLSearchParams({ lat: roundForNearby(lat), lng: roundForNearby(lng) });
    void (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/nearby-ride?${params.toString()}`);
        const data = (await res.json()) as { ok: true; result: NearbyRideResult } | { ok: false };
        if (alive) setResult(data.ok ? data.result : "error");
      } catch {
        if (alive) setResult("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  return result;
}
