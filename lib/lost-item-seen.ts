/**
 * 忘れ物さがしの「ここは見た」の印。端末の中だけに置く（サーバーには送らない）。
 * 足あとの id → 見た時刻。7日たった印は読み込むときに捨てる。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "surechigai.lostItem.seen.v1";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export type SeenMap = Record<string, number>;

export function pruneSeen(map: SeenMap, now: number): SeenMap {
  const out: SeenMap = {};
  for (const [id, at] of Object.entries(map)) {
    if (typeof at === "number" && now - at < KEEP_MS) out[id] = at;
  }
  return out;
}

export async function loadSeen(now = Date.now()): Promise<SeenMap> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return pruneSeen(parsed as SeenMap, now);
  } catch {
    return {};
  }
}

export async function saveSeen(map: SeenMap): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // 保存できなくても、この画面の中では印が付いたまま使える
  }
}
