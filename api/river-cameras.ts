/**
 * api/river-cameras.ts
 *
 * 地図の中心の近くにある河川カメラ（国交省「川の防災情報」）を近い順に最大40台返す。
 *
 * ★一覧は同梱データ（lib/live-camera/river-cameras-data.ts・約1.3MB）を読むだけ。river.go.jp には問い合わせない
 *   （川の防災情報は、ツールによる定期的なデータ収集を控えるよう求めている。docs/live-camera-map-research.md）。
 * ★Node ランタイム。データが大きく edge の容量制限に当たるため（他の api/*.ts は edge）。
 * ★座標は約1kmに丸めてから計算し、CDN で1日まとめる。位置は保存しない。
 * ★失敗はすべて 200 + {ok:false}（api/nearby-ride.ts と同じ。補助情報なので取れなければ出さないだけ）。
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  decodeRiverCameras,
  nearestRiverCameras,
  roundForRiverCameras,
  RIVER_CAMERA_LIMIT,
  type RiverCamera,
} from "../lib/live-camera/river-camera.js";
import { RIVER_CAMERAS_COMPACT } from "../lib/live-camera/river-cameras-data.js";

const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=86400";

let cameras: RiverCamera[] | null = null;
function allCameras(): RiverCamera[] {
  if (!cameras) cameras = decodeRiverCameras(RIVER_CAMERAS_COMPACT);
  return cameras;
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    const lat = Number(first(req.query?.lat));
    const lng = Number(first(req.query?.lng));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.setHeader("Cache-Control", "no-store");
      res.status(200).json({ ok: false });
      return;
    }
    const near = nearestRiverCameras(allCameras(), roundForRiverCameras(lat), roundForRiverCameras(lng), RIVER_CAMERA_LIMIT);
    res.setHeader("Cache-Control", CACHE_CONTROL);
    res.status(200).json({ ok: true, cameras: near });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ ok: false });
  }
}
