/**
 * OGP / X シェア用メタデータの純粋関数（vitest 可能）。
 * サーバーless では @/ エイリアス不可のため定数は直書き（lib/site-urls と同期）。
 */
const APP_ORIGIN = "https://surechigai.kimito.link";

export type ShareLocationInfo = {
  area: string | null;
  prefecture: string | null;
  /** 逆ジオコーディングの詳細住所。正確な地点を出すときのみ入る */
  address?: string | null;
  lat: number | null;
  lng: number | null;
  hasLocation: boolean;
  zoom: number;
  recordedAt: Date | null;
};

/** 共有テキスト用の市区町村ラベル（公開地点のみを渡す前提） */
export function resolveShareAreaLabel(info: ShareLocationInfo | null | undefined): string | null {
  if (!info) return null;
  return info.area ?? info.prefecture ?? null;
}

/**
 * OGP の見出し用に、可能なかぎり詳しい地名を返す。
 *
 * ユーザーの意図は「どこにいるかを正確に見せる」こと（2026-07-31 の判断）。
 * 隠す・消す・公開範囲を絞る手段はアプリ側に揃っているので、公開すると決めた足あとは
 * チェックイン画面と同じ粒度で見せる。address が無いときは市区町村へフォールバック。
 *
 * 逆ジオの address は "川岸, 岡谷街道, 川岸東四丁目, 川岸, 岡谷市, 長野県, 日本" のように
 * 冗長かつ重複を含むので、重複を畳んで読みやすい順（詳細→広域）に整える。
 */
export function resolveShareDetailedPlace(
  info: ShareLocationInfo | null | undefined,
): string | null {
  if (!info) return null;
  const raw = info.address?.trim();
  if (!raw) return resolveShareAreaLabel(info);

  const seen = new Set<string>();
  const parts: string[] = [];
  for (const piece of raw.split(",").map((s) => s.trim())) {
    if (!piece || piece === "日本") continue;
    if (seen.has(piece)) continue;
    seen.add(piece);
    parts.push(piece);
  }
  if (parts.length === 0) return resolveShareAreaLabel(info);
  // 長くなりすぎるとカードで省略されるので上限を設ける
  return parts.slice(0, 5).join(" ");
}

/** X シェア用 URL（?v= で Card キャッシュを bust。地点ヒントも付与） */
export function buildPublicSharePageUrl(
  slug: string,
  recordedAt: Date | null | undefined,
  origin = APP_ORIGIN,
  location?: ShareLocationInfo | null,
): string {
  const params = new URLSearchParams();
  const v = recordedAt?.getTime() ?? Date.now();
  params.set("v", String(v));
  if (location?.area) params.set("area", location.area);
  if (location?.prefecture) params.set("pref", location.prefecture);
  if (location?.hasLocation && location.lat != null && location.lng != null) {
    params.set("lat", String(location.lat));
    params.set("lng", String(location.lng));
    params.set("zoom", String(location.zoom));
  }
  return `${origin}/u/${slug}?${params.toString()}`;
}

export type ShareFeaturedTrailPoint = {
  id: number;
  h3R8: string;
  latGrid: number;
  lngGrid: number;
  lat: number;
  lng: number;
  accuracyM: number | null;
  municipality: string | null;
  prefecture: string | null;
  address: string | null;
  recordedAt: Date | string;
  visibility: string;
};

/**
 * /u/<slug> の「最新」表示を OGP と同じ公開地点に揃える。
 *
 * insertIfMissing: 一覧に無い地点を先頭に補うか（既定 true）。share が DB 由来（サーバー）なら補ってよいが、
 * URL のクエリ（誰でも書き換えられる）から作った地点は補わない。行っていない場所を
 * その人の足あととして見せてしまうため（2026-12-23 なりすまし対策）。
 */
export function featureShareLocationFirst<T extends ShareFeaturedTrailPoint>(
  locations: T[],
  share: ShareLocationInfo | null | undefined,
  options?: { insertIfMissing?: boolean },
): T[] {
  if (!share?.hasLocation || share.lat == null || share.lng == null) {
    return locations;
  }
  const recordedAt = share.recordedAt ?? new Date(0);
  const matchIndex = locations.findIndex(
    (loc) =>
      loc.municipality === share.area &&
      loc.prefecture === share.prefecture &&
      Math.abs(loc.lat - share.lat!) < 0.002 &&
      Math.abs(loc.lng - share.lng!) < 0.002,
  );
  if (matchIndex === 0) return locations;
  if (matchIndex > 0) {
    const next = [...locations];
    const [hit] = next.splice(matchIndex, 1);
    next.unshift(hit);
    return next;
  }
  if (options?.insertIfMissing === false) return locations;
  const featured = {
    id: -1,
    h3R8: "",
    latGrid: share.lat,
    lngGrid: share.lng,
    lat: share.lat,
    lng: share.lng,
    accuracyM: null,
    municipality: share.area,
    prefecture: share.prefecture,
    address: null,
    recordedAt,
    visibility: "public",
  } as T;
  return [featured, ...locations];
}

/** og:image クエリ（位置更新で v= が変わり X のキャッシュを bust） */
export function buildOgImageSearchParams(
  info: ShareLocationInfo,
  options?: { name?: string | null; avatar?: string | null },
): URLSearchParams {
  const params = new URLSearchParams();
  if (info.area) params.set("area", info.area);
  if (info.prefecture) params.set("pref", info.prefecture);
  if (info.hasLocation && info.lat != null && info.lng != null) {
    params.set("lat", String(info.lat));
    params.set("lng", String(info.lng));
    params.set("zoom", String(info.zoom));
  }
  if (info.recordedAt) {
    params.set("v", String(info.recordedAt.getTime()));
  }
  if (options?.name) params.set("name", options.name);
  // 地図の丸ピンに本人の X アイコンを出す（2026-08-19 指示: とまり木のように
  // 「丸＝その人のサムネ」で誰がどこに居るかを一目で分かるようにする）。
  // 画像は og 側で fetch するので、ここでは URL を渡すだけ。
  if (options?.avatar) params.set("avatar", options.avatar);
  return params;
}

/** HTML meta 用: クエリ最小の OGP 画像入口（302 → /api/og?...） */
export function buildOgRedirectMetaUrl(
  slug: string,
  recordedAt: Date | null | undefined,
  origin = APP_ORIGIN,
): string {
  const v = recordedAt?.getTime() ?? Date.now();
  return `${origin}/api/og-redirect/${slug}?v=${v}`;
}

/** 302 Location: 地図入り OGP 画像の実 URL */
export function buildOgRedirectImageTarget(input: {
  origin?: string;
  location: ShareLocationInfo | null;
  username?: string | null;
  /** 本人の X プロフィール画像。地図の丸ピンに使う */
  avatarUrl?: string | null;
  version?: string | number;
}): string {
  const origin = input.origin ?? APP_ORIGIN;
  const params =
    input.location?.hasLocation && input.location.lat != null && input.location.lng != null
      ? buildOgImageSearchParams(input.location, {
          name: input.username ?? null,
          avatar: input.avatarUrl ?? null,
        })
      : new URLSearchParams();

  if (input.version != null && input.version !== "") {
    params.set("v", String(input.version));
  }

  const qs = params.toString();
  return `${origin}/api/og${qs ? `?${qs}` : ""}`;
}

/** /u/<slug>?area=...&lat=... から OGP 用地点ヒントを復元（シェア URL 付属） */
export function parseShareLocationFromQuery(
  query: Record<string, string | string[] | undefined>,
): ShareLocationInfo | null {
  const single = (key: string): string | undefined => {
    const v = query[key];
    return Array.isArray(v) ? v[0] : v;
  };
  const area = single("area") ?? null;
  const prefecture = single("pref") ?? null;
  const latRaw = single("lat");
  const lngRaw = single("lng");
  const zoomRaw = single("zoom");
  const vRaw = single("v");
  const lat = latRaw != null ? Number(latRaw) : null;
  const lng = lngRaw != null ? Number(lngRaw) : null;
  const zoom = zoomRaw != null ? Number(zoomRaw) : 13;
  if (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) return null;
  if (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) return null;
  if (!area && lat == null) return null;
  const hasLocation =
    lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng);
  const recordedAt =
    vRaw != null && Number.isFinite(Number(vRaw))
      ? new Date(Number(vRaw))
      : null;
  return {
    area,
    prefecture,
    lat: hasLocation ? lat : null,
    lng: hasLocation ? lng : null,
    hasLocation,
    zoom: Number.isFinite(zoom) ? zoom : 13,
    recordedAt,
  };
}

/** 2点がほぼ同じ場所か（約 50m 以内）。詳しい住所を引き継いでよいかの判定 */
function isSamePoint(a: ShareLocationInfo, b: ShareLocationInfo): boolean {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return false;
  return Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lng - b.lng) < 0.0005;
}

/**
 * クエリ付きシェア URL（/u/<slug>?v=&lat=&lng=）の地点を、DB の最新地点より優先する。
 *
 * ★2026-12-10 変更: 以前は「DB に URL より新しい足あとがあれば最新を出す」だったため、
 * 8月の茅野市のポストが、後で行った西麻布・諏訪市のカードに化けていた（りんくさん報告）。
 * ポストした時の場所をそのまま出す。詳しい住所は同じ地点のときだけ DB から引き継ぐ。
 */
export function preferExplicitShareLocation(
  resolved: ShareLocationInfo | null | undefined,
  explicit: ShareLocationInfo | null | undefined,
): ShareLocationInfo | null {
  if (!explicit?.hasLocation || explicit.lat == null || explicit.lng == null) {
    return resolved ?? null;
  }
  if (explicit.address || !resolved?.address || !isSamePoint(explicit, resolved)) {
    return explicit;
  }
  return { ...explicit, address: resolved.address };
}
