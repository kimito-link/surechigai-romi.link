/**
 * 一覧に出す人の「X の @ID・表示名」の短期キャッシュ（2026-12-26）。
 *
 * さがす画面の県の図（これまでに誰か来た県）と、検索の @ID 照合で使う。
 * Clerk で入った人（openId が clerk:…）は @ID が users に無く、Clerk に聞かないと分からない。
 * 毎回全員を Clerk に聞くと、ログインと同じ CLERK_SECRET_KEY のレート制限を食う（別AIレビュー）ので:
 *   - 一度引いた人は 30 分覚える（@ID が無い人も「無い」と覚える）
 *   - 1回に新しく聞くのは maxResolve 人まで。残りは次の呼び出しで引く
 *   - X API（月100件の無料枠）は呼ばない（skipExternalEnrich）
 *   - 解決が例外で失敗したときは覚えない（全員「@ID 無し」と覚えて県の色が消えるのを防ぐ）
 * 掲載条件（停止中・非公開・ブロック）は呼び出し側が毎回 DB で見る。ここは @ID だけ。
 */
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../../../drizzle/schema/index.js";
import {
  resolvePrefectureCreatorProfiles,
  toPrefectureCreatorListProfile,
  type PrefectureCreatorUserRecord,
} from "./prefecture-creator-profiles.js";

type DB = PostgresJsDatabase<typeof schema>;

export type ListedHandle = { twitterHandle: string | null; displayName: string };

const TTL_MS = 30 * 60 * 1000;
/**
 * @ID が見つからなかった人を覚える時間。Clerk への問い合わせが一部失敗しても例外にならず
 * 「見つからない」と同じ形で返る（server/clerk-profile-sync.ts）ため、長く覚えると
 * その人が県の図・検索から30分消える（2026-12-26 別AIレビュー2回目）。短くして早めに聞き直す。
 */
const NEGATIVE_TTL_MS = 3 * 60 * 1000;
const cache = new Map<number, ListedHandle & { at: number }>();

/** テスト用 */
export function clearListedHandleCache(): void {
  cache.clear();
}

/**
 * users の @ID・表示名を返す。キャッシュに無い人は先頭から maxResolve 人だけ引く。
 * 引けなかった人（上限超え・失敗）は返り値に入らない＝呼び出し側では「まだ分からない」として扱う。
 */
export async function getListedHandles(
  db: DB,
  users: PrefectureCreatorUserRecord[],
  maxResolve: number,
  now = Date.now(),
): Promise<Map<number, ListedHandle>> {
  const out = new Map<number, ListedHandle>();
  const missing: PrefectureCreatorUserRecord[] = [];
  for (const u of users) {
    const hit = cache.get(u.id);
    if (hit && now - hit.at < (hit.twitterHandle ? TTL_MS : NEGATIVE_TTL_MS)) {
      out.set(u.id, { twitterHandle: hit.twitterHandle, displayName: hit.displayName });
    } else {
      missing.push(u);
    }
  }
  const toResolve = missing.slice(0, Math.max(0, maxResolve));
  if (toResolve.length === 0) return out;

  let failed = false;
  const profiles = await resolvePrefectureCreatorProfiles(db, toResolve, {
    skipExternalEnrich: true,
    onFailed: () => {
      failed = true;
    },
  });
  if (failed) return out;

  for (const u of toResolve) {
    const cached = profiles.get(u.id) ?? null;
    // ★解決結果が null の人は @ID 無しとして扱う。解決の途中で表示名の一致から u.twitterUsername が
    //   書き換わることがあり、toPrefectureCreatorListProfile(u, null) だとそれを @ID にしてしまう
    //   （X の手がかりが無い別アカウントに他人の @ID が付く。2026-12-26 別AIレビュー2回目）。
    const p = cached
      ? toPrefectureCreatorListProfile(u, cached)
      : { twitterHandle: null, displayName: u.name?.trim() || "名無し" };
    const entry = { twitterHandle: p.twitterHandle, displayName: p.displayName };
    cache.set(u.id, { ...entry, at: now });
    out.set(u.id, entry);
  }
  return out;
}
