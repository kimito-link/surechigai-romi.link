/**
 * modules/encounter/core/street-name.ts
 *
 * チェックインした地点の「通りの名前」を Nominatim の結果から選ぶ（2026-12-29 りんくさん了承の案）。
 *
 * ★名前を作らない。OpenStreetMap に登録された「道路そのものの名前」だけを返し、
 *   怪しいときは null（画面は町名だけを出す）。
 *
 * なぜ既存の逆ジオ（zoom=18）の address.road を使わないか（2026-12-29 実測）:
 *   zoom=18 は近くの建物・設備の住所の「道」を返すので、
 *   東京駅で「エレベーター;2階」、新潟で「164」のような値が入る。
 *   zoom=17&layer=address で返る highway の name の方が正確（例: 東上野二丁目 → 昭和通り trunk）。
 *   それでも「B1F」(地下街の通路) や「JR東京駅;9番線」(footway) が混ざるので、
 *   道路の種類と名前の形でふるい落とす。
 *
 * DB・fetch に非依存の純粋関数（テスト: __tests__/street-name.test.ts）。
 */

/** 通りとして名前を出してよい道路の種類（OSM highway=*）。歩道・階段・駐車場の通路・ホームは除く。 */
const STREET_TYPES = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
]);

/** GPS の誤差がこれより大きいと、隣の通りの名前を出しかねないので出さない（m）。 */
export const STREET_MAX_ACCURACY_M = 50;

/** 返ってきた道路の範囲（boundingbox）から、この距離より外にいたら別の道とみなす（m）。 */
const STREET_BBOX_MARGIN_M = 60;

/** 設備・階・ホームの名前（道路名ではない）。 */
const NOT_STREET_WORDS = /(番線|ホーム|改札|階|エレベーター|エスカレーター|駐車場|出口|入口|連絡通路|コンコース)/;

/** 「B1F」「2F」「164」のような番号だけの名前。 */
const CODE_ONLY = /^[A-Za-zＡ-Ｚａ-ｚ]?[0-9０-９]+[A-Za-zＡ-Ｚａ-ｚ]?$/;

/** 日本語（漢字・ひらがな・カタカナ）を1文字以上含む。英字だけの名前は表示が崩れやすいので出さない。 */
const HAS_JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Nominatim reverse（format=jsonv2）の必要な所だけ。 */
export type NominatimStreetResponse = {
  category?: string;
  /** format=json の場合はこちらに入る */
  class?: string;
  type?: string;
  name?: string;
  boundingbox?: [string, string, string, string] | string[];
};

/** 名前の形だけを見る。道路名として出してよければ整えた名前、だめなら null。 */
export function cleanStreetName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const name = raw.trim();
  if (name.length < 2 || name.length > 30) return null;
  if (name.includes(";")) return null;
  if (CODE_ONLY.test(name)) return null;
  if (NOT_STREET_WORDS.test(name)) return null;
  if (!HAS_JAPANESE.test(name)) return null;
  return name;
}

function isInsideBoundingBox(
  lat: number,
  lng: number,
  bbox: NominatimStreetResponse["boundingbox"],
): boolean {
  if (!bbox || bbox.length !== 4) return false;
  const [minLat, maxLat, minLng, maxLng] = bbox.map(Number);
  if (![minLat, maxLat, minLng, maxLng].every(Number.isFinite)) return false;
  const marginLat = STREET_BBOX_MARGIN_M / 111_320;
  const marginLng = STREET_BBOX_MARGIN_M / (111_320 * Math.cos((lat * Math.PI) / 180));
  return (
    lat >= minLat - marginLat &&
    lat <= maxLat + marginLat &&
    lng >= minLng - marginLng &&
    lng <= maxLng + marginLng
  );
}

/**
 * Nominatim の結果から通り名を選ぶ。
 * @param accuracyM 記録時の GPS 精度。不明(null)は出してよい扱い（Web の手動補正など）。
 */
export function pickStreetName(
  data: NominatimStreetResponse | null | undefined,
  point: { lat: number; lng: number; accuracyM: number | null },
): string | null {
  if (!data) return null;
  if (point.accuracyM != null && !(point.accuracyM <= STREET_MAX_ACCURACY_M)) return null;
  const category = data.category ?? data.class;
  if (category !== "highway") return null;
  if (!data.type || !STREET_TYPES.has(data.type)) return null;
  if (!isInsideBoundingBox(point.lat, point.lng, data.boundingbox)) return null;
  return cleanStreetName(data.name);
}
