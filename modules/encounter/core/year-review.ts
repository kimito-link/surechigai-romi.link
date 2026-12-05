/**
 * 年間ふり返り（「2026年の足あと」）の集計。純関数。DB は呼び出し側。
 *
 * 課金導線の設計案（2026-12-03）の Phase 0: ふり返りは無料で見られ、X にシェアできる。
 * 足あとが溜まった実感を「見える化」するのが目的なので、数字は正確に出す
 * （丸めたり、場所をぼかしたりしない）。
 */

export type YearReviewRow = {
  recordedAt: Date | string;
  prefecture: string | null;
  municipality: string | null;
};

export type YearReview = {
  year: number;
  /** この年の足あと（チェックイン）の数 */
  total: number;
  /** 足あとを残した日数（日本時間） */
  activeDays: number;
  /** 都道府県ごとの件数。多い順、同数なら名前順 */
  prefectures: { name: string; count: number }[];
  /** 足あとを残した市区町村の数 */
  municipalityCount: number;
  /** この年に初めて足あとを残した市区町村（初訪問の日付順、最大 limit 件） */
  newMunicipalities: { prefecture: string; municipality: string; firstAt: string }[];
  /** 初めて足あとを残した市区町村の総数（newMunicipalities は上限で切るため別に持つ） */
  newMunicipalityCount: number;
  /** 1月〜12月の件数（長さ12） */
  months: number[];
  /** その年の最初と最後の足あと（ISO 文字列）。0件なら null */
  firstAt: string | null;
  lastAt: string | null;
};

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toDate(v: Date | string): Date | null {
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 日本時間での「年」 */
export function jstYear(d: Date = new Date()): number {
  return new Date(d.getTime() + JST_OFFSET_MS).getUTCFullYear();
}

/** 日本時間のその年の始まりと翌年の始まり（UTC の Date）。[start, end) */
export function jstYearRange(year: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, 0, 1) - JST_OFFSET_MS),
    end: new Date(Date.UTC(year + 1, 0, 1) - JST_OFFSET_MS),
  };
}

/** 市区町村を一意にするキー（同名の市区町村が別の県にあるため県と組にする） */
export function municipalityKey(prefecture: string, municipality: string): string {
  return `${prefecture}\u0000${municipality}`;
}

/**
 * @param rows その年の足あと（範囲外の行が混ざっていても捨てる）
 * @param priorKeys その年より前に足あとがある市区町村のキー（municipalityKey）
 */
export function buildYearReview(
  year: number,
  rows: readonly YearReviewRow[],
  priorKeys: ReadonlySet<string>,
  options: { newLimit?: number } = {},
): YearReview {
  const newLimit = options.newLimit ?? 30;
  const { start, end } = jstYearRange(year);
  const months = new Array<number>(12).fill(0);
  const days = new Set<string>();
  const prefCounts = new Map<string, number>();
  const muniKeys = new Set<string>();
  const firstVisit = new Map<string, { prefecture: string; municipality: string; at: Date }>();
  let total = 0;
  let first: Date | null = null;
  let last: Date | null = null;

  for (const row of rows) {
    const at = toDate(row.recordedAt);
    if (!at || at < start || at >= end) continue;
    total += 1;
    const jst = new Date(at.getTime() + JST_OFFSET_MS);
    months[jst.getUTCMonth()] += 1;
    days.add(jst.toISOString().slice(0, 10));
    if (!first || at < first) first = at;
    if (!last || at > last) last = at;

    const pref = row.prefecture?.trim();
    if (!pref) continue;
    prefCounts.set(pref, (prefCounts.get(pref) ?? 0) + 1);

    const muni = row.municipality?.trim();
    if (!muni) continue;
    const key = municipalityKey(pref, muni);
    muniKeys.add(key);
    if (priorKeys.has(key)) continue;
    const seen = firstVisit.get(key);
    if (!seen || at < seen.at) firstVisit.set(key, { prefecture: pref, municipality: muni, at });
  }

  const prefectures = [...prefCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ja"));

  const newAll = [...firstVisit.values()].sort((a, b) => a.at.getTime() - b.at.getTime());

  return {
    year,
    total,
    activeDays: days.size,
    prefectures,
    municipalityCount: muniKeys.size,
    newMunicipalities: newAll.slice(0, newLimit).map((v) => ({
      prefecture: v.prefecture,
      municipality: v.municipality,
      firstAt: v.at.toISOString(),
    })),
    newMunicipalityCount: newAll.length,
    months,
    firstAt: first ? first.toISOString() : null,
    lastAt: last ? last.toISOString() : null,
  };
}

/** X に載せる本文。数字だけで、場所の名前は本人が選んで書けるよう入れない */
export function buildYearReviewShareText(review: Pick<YearReview, "year" | "total" | "prefectures" | "municipalityCount">): string {
  if (review.total === 0) return `${review.year}年の足あとを、すれ違ひ通信で残しはじめた。`;
  return `${review.year}年は${review.prefectures.length}都道府県・${review.municipalityCount}市区町村に、${review.total}回の足あとを残した。`;
}
