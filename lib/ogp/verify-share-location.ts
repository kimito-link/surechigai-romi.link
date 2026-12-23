/**
 * /u/<slug> の OGP に出す場所を、その人が本当に記録した足あとに限る。2026-12-23。
 *
 * 経緯: /u/<slug>?v=<足あとの無い時刻>&area=x&lat=35&lng=138 のように URL の値だけで、
 * 他人のページに「x にいるよ」のカードが描かれ、凍結保存までされていた（なりすまし）。
 * URL の v・lat・lng は「どの足あとか」を指す手がかりとしてだけ使い、
 * 地名・座標は必ず DB の行から取る。見つからなければ最新の公開地点（info）を出す。
 *
 * ★カードの見た目・場所の正確さは変えない（CLAUDE.md ディレクティブ 0.7）。
 *   本物の足あとはこれまで通り正確な座標・詳しい住所で出る。
 */
import type { SharedFootprintLookup } from "../../modules/encounter/db/queries.js";
import type { ShareLocationInfo } from "./share-meta.js";

/** URL の座標で足あとを探すときの許容差（≒50m）。古いシェア URL の座標の丸めを吸収する */
export const PAGE_FOOTPRINT_TOLERANCE_DEG = 0.0005;
/**
 * og:image の凍結入口で照合するときの許容差（≒2m）。HTML は DB の値をそのまま出すが、
 * 列が real（単精度）なので SQL 側の比較で 1e-5 程度ずれる。
 */
export const IMAGE_FOOTPRINT_TOLERANCE_DEG = 0.00002;

export type FootprintLookups = {
  /** v（記録時刻）で1件引く */
  at: (recordedAt: Date) => Promise<SharedFootprintLookup>;
  /** 座標で、その人の公開の足あとを引く */
  near: (lat: number, lng: number, toleranceDeg: number) => Promise<SharedFootprintLookup>;
};

function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 14;
  return Math.min(Math.max(Math.round(zoom), 3), 18);
}

function fromFootprint(
  fp: Extract<SharedFootprintLookup, { status: "found" }>,
  zoom: number,
): ShareLocationInfo {
  return {
    area: fp.area,
    prefecture: fp.prefecture,
    address: fp.address,
    lat: fp.lat,
    lng: fp.lng,
    hasLocation: true,
    zoom: clampZoom(zoom),
    recordedAt: fp.recordedAt,
  };
}

/**
 * HTML に出す場所を決める。queryHint は parseShareLocationFromQuery の結果（URL の値）。
 * 戻り値の場所はすべて DB 由来（info か、その人の足あと）。URL の地名・座標はそのまま使わない。
 */
export async function resolveVerifiedShareLocation(input: {
  info: ShareLocationInfo | null;
  queryHint: ShareLocationInfo | null;
  lookups: FootprintLookups;
}): Promise<ShareLocationInfo | null> {
  const { info, queryHint, lookups } = input;
  if (!queryHint) return info;

  if (queryHint.recordedAt && Number.isFinite(queryHint.recordedAt.getTime())) {
    const fp = await lookups.at(queryHint.recordedAt);
    if (fp.status === "found") return fromFootprint(fp, queryHint.zoom);
    if (fp.status === "hidden") return info;
  }

  if (queryHint.hasLocation && queryHint.lat != null && queryHint.lng != null) {
    const fp = await lookups.near(queryHint.lat, queryHint.lng, PAGE_FOOTPRINT_TOLERANCE_DEG);
    if (fp.status === "found") return fromFootprint(fp, queryHint.zoom);
  }

  return info;
}

/** og:image の /api/og クエリとして許すキー（HTML が組み立てるものだけ。name・avatar は出さない） */
const ALLOWED_OG_KEYS = new Set(["area", "pref", "lat", "lng", "zoom", "v"]);

/**
 * /api/u/<slug>?img=1&og=<...> の og が、その人の本物の足あとを描くものか。
 * 地名・都道府県・座標が DB の行と一致しないものは描かない・凍結しない。
 */
export async function isVerifiedFrozenOgQuery(
  ogUrl: string,
  near: FootprintLookups["near"],
): Promise<boolean> {
  let params: URLSearchParams;
  try {
    params = new URL(ogUrl).searchParams;
  } catch {
    return false;
  }
  for (const key of params.keys()) {
    if (!ALLOWED_OG_KEYS.has(key)) return false;
  }
  for (const key of ALLOWED_OG_KEYS) {
    if (params.getAll(key).length > 1) return false;
  }
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  if (!params.get("lat") || !params.get("lng") || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  const fp = await near(lat, lng, IMAGE_FOOTPRINT_TOLERANCE_DEG);
  if (fp.status !== "found") return false;
  return (params.get("area") ?? "") === (fp.area ?? "") && (params.get("pref") ?? "") === (fp.prefecture ?? "");
}
