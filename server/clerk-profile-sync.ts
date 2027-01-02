/**
 * Clerk ユーザーの X プロフィールを DB に同期する（サーバー専用）。
 */

import { createClerkClient } from "@clerk/backend";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../drizzle/schema/index.js";
import { twitterUserCache } from "../drizzle/schema/index.js";
import {
  extractClerkUserIdFromOpenId,
  extractTwitterProfileFromClerkUser,
  hasNoXExternalAccount,
  type ClerkTwitterProfile,
} from "../lib/clerk-twitter-profile.js";
import { normalizeTwitterUsername } from "../lib/twitter-username.js";

type DB = PostgresJsDatabase<typeof schema>;

export type { ClerkTwitterProfile };

/** users.twitterUserCache + shareSlug を Clerk 情報で更新する。 */
export async function syncClerkTwitterProfileToDb(
  db: DB,
  userId: number,
  profile: ClerkTwitterProfile,
): Promise<void> {
  void userId;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db
    .insert(twitterUserCache)
    .values({
      twitterUsername: profile.twitterUsername,
      twitterId: profile.twitterId,
      displayName: profile.displayName,
      profileImage: profile.profileImage,
      followersCount: 0,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: twitterUserCache.twitterUsername,
      set: {
        twitterId: profile.twitterId,
        displayName: profile.displayName,
        profileImage: profile.profileImage,
        expiresAt,
        updatedAt: new Date(),
      },
    });
}

/**
 * openId が clerk:* のユーザー向けに Clerk API から X プロフィールを取得する。
 * onNoProfile: Clerk でその人は見つかったが X のプロフィールが取れなかったときに呼ぶ。noX=true は X の連携が1つも無い人
 * （Apple・Google だけで入った人。「X 未連携」と出す）、false は X の連携が壊れている・ハンドルが無い人。
 * Clerk に聞けなかった人とは分ける＝聞けなかった人は「X アカウント不明」のまま）。
 */
export async function fetchClerkTwitterProfiles(
  openIds: string[],
  onNoProfile?: (openId: string, noX: boolean, fallbackImageUrl?: string | null) => void,
): Promise<Map<string, ClerkTwitterProfile>> {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  const result = new Map<string, ClerkTwitterProfile>();
  if (!secretKey || openIds.length === 0) return result;

  const clerk = createClerkClient({ secretKey });
  const uniqueIds = [
    ...new Set(
      openIds
        .map(extractClerkUserIdFromOpenId)
        .filter((id): id is string => !!id),
    ),
  ];

  // ★getUser を人数分叩かない（2026-08-07）。
  // getUserList は userId 配列を受けて1リクエストで返せる（上限500件）。
  // N人で N リクエストだった経路を 1 リクエストに束ねる。
  // Clerk のレート制限に当たると一覧全体のプロフィールが欠けるため、
  // 一括が失敗したときだけ従来の個別取得にフォールバックする（表示を止めない）。
  const CLERK_USER_LIST_LIMIT = 500;
  // 一括で答えが出た人（X あり・X なし）。途中のかたまりで失敗したとき、個別取得で聞き直さない
  const answered = new Set<string>();
  try {
    for (let i = 0; i < uniqueIds.length; i += CLERK_USER_LIST_LIMIT) {
      const chunk = uniqueIds.slice(i, i + CLERK_USER_LIST_LIMIT);
      const page = await clerk.users.getUserList({
        userId: chunk,
        limit: CLERK_USER_LIST_LIMIT,
      });
      for (const clerkUser of page.data) {
        const profile = extractTwitterProfileFromClerkUser(clerkUser);
        if (profile) result.set(`clerk:${clerkUser.id}`, profile);
        else onNoProfile?.(`clerk:${clerkUser.id}`, hasNoXExternalAccount(clerkUser), clerkUser.imageUrl ?? null);
        answered.add(clerkUser.id);
      }
    }
    return result;
  } catch (err) {
    console.warn("[ClerkProfileSync] getUserList failed, falling back:", err);
  }

  await Promise.all(
    uniqueIds.filter((id) => !answered.has(id)).map(async (clerkUserId) => {
      try {
        const clerkUser = await clerk.users.getUser(clerkUserId);
        const profile = extractTwitterProfileFromClerkUser(clerkUser);
        if (profile) result.set(`clerk:${clerkUserId}`, profile);
        else onNoProfile?.(`clerk:${clerkUserId}`, hasNoXExternalAccount(clerkUser), clerkUser.imageUrl ?? null);
      } catch (err) {
        console.warn("[ClerkProfileSync] getUser failed:", clerkUserId, err);
      }
    }),
  );

  return result;
}

/** 都道府県一覧などで twitterUsername 未設定の Clerk ユーザーをバックフィルする。 */
export async function backfillClerkTwitterProfiles(
  db: DB,
  userRows: Array<{ id: number; openId: string; twitterUsername?: string | null; twitterId?: string | null }>,
): Promise<void> {
  const needsBackfill = userRows.filter(
    (u) => !normalizeTwitterUsername(u.twitterUsername) && u.openId.startsWith("clerk:"),
  );
  if (needsBackfill.length === 0) return;

  const profiles = await fetchClerkTwitterProfiles(needsBackfill.map((u) => u.openId));
  await Promise.all(
    needsBackfill.map(async (user) => {
      const profile = profiles.get(user.openId);
      if (!profile) return;
      await syncClerkTwitterProfileToDb(db, user.id, profile);
      user.twitterUsername = profile.twitterUsername;
      user.twitterId = profile.twitterId;
    }),
  );
}

/** 一覧表示向け: 全 Clerk ユーザーの X プロフィールを取得（毎回 Clerk 画像を優先） */
export async function loadClerkTwitterProfilesForUsers(
  db: DB,
  userRows: Array<{
    id: number;
    openId: string;
    twitterUsername?: string | null;
    twitterId?: string | null;
  }>,
): Promise<Map<string, ClerkTwitterProfile>> {
  const clerkUsers = userRows.filter((u) => u.openId.startsWith("clerk:"));
  if (clerkUsers.length === 0) return new Map();

  const profiles = await fetchClerkTwitterProfiles(clerkUsers.map((u) => u.openId));
  await Promise.all(
    clerkUsers.map(async (user) => {
      const profile = profiles.get(user.openId);
      if (!profile) return;
      user.twitterUsername = profile.twitterUsername;
      user.twitterId = profile.twitterId;
      await syncClerkTwitterProfileToDb(db, user.id, profile);
    }),
  );
  return profiles;
}
