/**
 * さがす画面の「最近見た人」「最近の検索」を端末に覚える（本番 DB には書かない）。
 * AsyncStorage。消す操作で全部消える。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const PEOPLE_KEY = "surechigai_x_account_search_recent_people_v1";
const QUERIES_KEY = "surechigai_x_account_search_recent_queries_v1";
const MAX_PEOPLE = 12;
const MAX_QUERIES = 12;

export type RecentXPerson = {
  id: string;
  name: string;
  username: string;
  profileImage: string;
  /** 押したときに分かっていたフォロワー数（無料で既に持っている値だけ）。無ければ出さない */
  followersCount?: number;
  /** 足あとのページへ行けるとき */
  shareSlug?: string | null;
  kimitoProfileUrl?: string | null;
  seenAt: number;
};

export type RecentXQuery = {
  text: string;
  at: number;
};

function asPerson(raw: unknown): RecentXPerson | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.username !== "string" || !o.username.trim()) return null;
  if (typeof o.name !== "string") return null;
  return {
    id: typeof o.id === "string" ? o.id : "",
    name: o.name,
    username: o.username.replace(/^@/, ""),
    profileImage: typeof o.profileImage === "string" ? o.profileImage : "",
    ...(typeof o.followersCount === "number" && o.followersCount > 0
      ? { followersCount: o.followersCount }
      : {}),
    shareSlug: typeof o.shareSlug === "string" ? o.shareSlug : null,
    kimitoProfileUrl: typeof o.kimitoProfileUrl === "string" ? o.kimitoProfileUrl : null,
    seenAt: typeof o.seenAt === "number" ? o.seenAt : Date.now(),
  };
}

export async function loadRecentPeople(): Promise<RecentXPerson[]> {
  try {
    const raw = await AsyncStorage.getItem(PEOPLE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // 覚えた shareSlug は、押したときにサーバーでいまも公開かを確かめるための手がかりとしてだけ読む。
    // そのまま行き先には使わない（覚えたあとに足あとを公開から変えた人の古い行き先を開かないため）。
    return parsed
      .map(asPerson)
      .filter((p): p is RecentXPerson => !!p)
      .slice(0, MAX_PEOPLE);
  } catch {
    return [];
  }
}

export async function loadRecentQueries(): Promise<RecentXQuery[]> {
  try {
    const raw = await AsyncStorage.getItem(QUERIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (q): q is RecentXQuery =>
          !!q && typeof q === "object" && typeof (q as RecentXQuery).text === "string",
      )
      .map((q) => ({
        text: String(q.text).trim(),
        at: typeof q.at === "number" ? q.at : Date.now(),
      }))
      .filter((q) => q.text.length > 0)
      .slice(0, MAX_QUERIES);
  } catch {
    return [];
  }
}

export async function rememberRecentPerson(
  person: Omit<RecentXPerson, "seenAt"> & { seenAt?: number },
): Promise<RecentXPerson[]> {
  const username = person.username.replace(/^@/, "");
  const next: RecentXPerson = {
    id: person.id || "",
    name: person.name || username,
    username,
    profileImage: person.profileImage || "",
    ...(typeof person.followersCount === "number" && person.followersCount > 0
      ? { followersCount: person.followersCount }
      : {}),
    shareSlug: person.shareSlug ?? null,
    kimitoProfileUrl: person.kimitoProfileUrl ?? null,
    seenAt: person.seenAt ?? Date.now(),
  };
  const prev = await loadRecentPeople();
  // 同じ人をあとから押したとき、そのときに分からなかった写真・フォロワー数・kimito.link の行き先は、前に覚えた値を残す。
  // shareSlug は残さない（足あとを公開から変えた人の古い行き先を使い続けないため）。
  const old = prev.find((p) => p.username.toLowerCase() === username.toLowerCase());
  if (old) {
    if (!next.profileImage && old.profileImage) next.profileImage = old.profileImage;
    if (next.followersCount == null && old.followersCount != null) next.followersCount = old.followersCount;
    if (!next.kimitoProfileUrl && old.kimitoProfileUrl) next.kimitoProfileUrl = old.kimitoProfileUrl;
  }
  const merged = [
    next,
    ...prev.filter((p) => p.username.toLowerCase() !== username.toLowerCase()),
  ].slice(0, MAX_PEOPLE);
  try {
    await AsyncStorage.setItem(PEOPLE_KEY, JSON.stringify(merged));
  } catch (error) {
    console.warn("[x-account-search-history] people save failed:", error);
  }
  return merged;
}

export async function rememberRecentQuery(text: string): Promise<RecentXQuery[]> {
  const t = text.trim().replace(/^@/, "");
  if (t.length < 1) return loadRecentQueries();
  const prev = await loadRecentQueries();
  const next: RecentXQuery[] = [
    { text: t, at: Date.now() },
    ...prev.filter((q) => q.text.toLowerCase() !== t.toLowerCase()),
  ].slice(0, MAX_QUERIES);
  try {
    await AsyncStorage.setItem(QUERIES_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[x-account-search-history] queries save failed:", error);
  }
  return next;
}

export async function clearRecentSearchHistory(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([PEOPLE_KEY, QUERIES_KEY]);
  } catch (error) {
    console.warn("[x-account-search-history] clear failed:", error);
  }
}
