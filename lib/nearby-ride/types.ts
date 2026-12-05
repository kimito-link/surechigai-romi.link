/**
 * 「この近くの乗りもの・トイレ」（nearby-ride-map と連携）の型。
 * api/nearby-ride.ts（中継）と hooks/use-nearby-ride.ts の両方が使う。
 */
export const NEARBY_RIDE_SITE = "https://nearby-ride-map.vercel.app";

/** 「地図で全部見る」の行き先。流入元が分かるよう utm を付ける（nearby-ride-map 側で inbound として計測） */
export function nearbyRideOpenUrl(campaign = "checkin"): string {
  return `${NEARBY_RIDE_SITE}/?utm_source=surechigai&utm_medium=referral&utm_campaign=${encodeURIComponent(campaign)}`;
}
export const NEARBY_RIDE_OPEN_URL = nearbyRideOpenUrl("checkin");

/**
 * その場所の近くを Google マップで検索する URL（API 不使用＝料金0円）。
 * 評価・口コミは Google の画面で見てもらう。座標は丸めない（場所は正確に出す方針）。
 */
/** X に流すトイレ情報のハッシュタグ。投稿も閲覧も X で完結させる（アプリ内に書き込み・DB を作らない） */
export const TOILET_HASHTAG = "すれ違ひトイレ";

/** その場所を指す Google マップの URL（座標は丸めない） */
export function googleMapsPlaceUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

/** 「トイレ情報を X で教える」の下書き文。使った人が ○／× を消して残すだけで済む形 */
export function toiletReportText(placeLabel: string | null): string {
  const where = placeLabel ? `${placeLabel}のトイレ` : "ここのトイレ";
  return `【${where}】\n借りられた：○／×\nウォシュレット：あり／なし\n便座除菌：あり／なし\n`;
}

/** X でみんなのトイレ情報を探す URL（ハッシュタグ＋地名、新しい順） */
export function toiletSearchUrl(placeLabel: string | null): string {
  const q = placeLabel ? `#${TOILET_HASHTAG} ${placeLabel}` : `#${TOILET_HASHTAG}`;
  return `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
}

export function googleMapsNearbyUrl(lat: number, lng: number, query = "グルメ"): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},17z`;
}

/**
 * 中継APIに渡す座標の丸め（小数3桁 ≒ 約100m）。
 * 同じ場所の問い合わせを CDN で1分まとめられる（上流への負荷と費用を抑える）。徒歩の分数は1分程度しか変わらない。
 */
export function roundForNearby(v: number): string {
  return v.toFixed(3);
}

export type NearbyRideItem = {
  kind: "ride" | "toilet";
  /** 表示名（ポート名・トイレ名） */
  name: string;
  /** 乗りもの: サービス名 / トイレ: 「公衆トイレ」など */
  sub: string;
  walkMin: number;
  /** 乗りもの: 空き台数（不明は null）。トイレは常に null */
  available: number | null;
};

export type NearbyRideResult = {
  rides: NearbyRideItem[];
  toilets: NearbyRideItem[];
  /** 公開データの無いサービス（LUUP など）のエリア名 */
  areas: string[];
  /** データの出典（画面に表示する。CC BY の条件） */
  credits: string[];
};

/** 上流（nearby-ride-map）の返り値から、画面に出す分だけを取り出す。純粋関数 */
export function pickNearbyRide(
  nearby: unknown,
  toilets: unknown,
  limit = 3,
): NearbyRideResult {
  const out: NearbyRideResult = { rides: [], toilets: [], areas: [], credits: [] };
  const n = (nearby ?? {}) as {
    spots?: Array<Record<string, unknown>>;
    labels?: Record<string, string>;
    credits?: string[];
  };
  const labels = n.labels ?? {};
  for (const s of n.spots ?? []) {
    if (s.kind === "area") {
      const label = labels[String(s.service)] ?? String(s.service);
      if (!out.areas.includes(label)) out.areas.push(label);
      continue;
    }
    if (typeof s.name !== "string" || typeof s.walkMin !== "number") continue;
    // 空きが0台のポートは後ろへ（行っても乗れない）
    out.rides.push({
      kind: "ride",
      name: s.name,
      sub: labels[String(s.service)] ?? String(s.service),
      walkMin: s.walkMin,
      available: typeof s.available === "number" ? s.available : null,
    });
  }
  out.rides = out.rides
    .map((r, i) => ({ r, i }))
    .sort((a, b) => Number(a.r.available === 0) - Number(b.r.available === 0) || a.i - b.i)
    .map((x) => x.r)
    .slice(0, limit);

  const t = (toilets ?? {}) as { toilets?: Array<Record<string, unknown>>; credits?: string[] };
  out.toilets = (t.toilets ?? [])
    .filter((x) => typeof x.walkMin === "number")
    .sort((a, b) => (a.walkMin as number) - (b.walkMin as number))
    .slice(0, limit)
    .map((x) => ({
      kind: "toilet" as const,
      name: typeof x.name === "string" && x.name ? x.name : x.kind === "borrow" ? "借りられるトイレ" : "公衆トイレ",
      sub: x.kind === "borrow" ? "ホテル・デパートなど" : "公衆トイレ",
      walkMin: x.walkMin as number,
      available: null,
    }));

  const hasRide = out.rides.length > 0;
  const hasToilet = out.toilets.length > 0;
  if (hasRide) out.credits.push(...(n.credits ?? []));
  if (hasToilet) out.credits.push(...(t.credits ?? []));
  return out;
}
