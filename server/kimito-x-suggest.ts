/**
 * 打っている途中の X アカウント候補（無料）。有料の X Search は使わない。
 *
 * 出どころ: kimito.link シリーズの登録者（Clerk の部分一致 → 公開の X 連携がある人）。
 * ★公開ページを非公開にしている人は出さない（isKimitoPagePublic）。
 * ★フォロワー数は実測があるときだけ（readKimitoFollowers）。数字は作らない。
 */
import { createClerkClient } from "@clerk/backend";
import { isKimitoPagePublic } from "./kimito-public-page.js";
import { readKimitoFollowers } from "../lib/kimito-followers.js";
import { normalizeTwitterAvatarUrl } from "../lib/profile-image.js";
import { kimitoProfileHref, normalizeXUsername } from "../lib/x/person-link.js";
import { isXProvider } from "../lib/resolve-x-username.js";

type ExternalAccountLite = {
  provider?: string;
  username?: string | null;
  providerUserId?: string | null;
  imageUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  verification?: { status?: string | null } | null;
};

export type KimitoClerkUserLite = {
  id?: string | null;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
  publicMetadata?: unknown;
  externalAccounts?: ExternalAccountLite[] | null;
};

export type KimitoSuggestDeps = {
  listByQuery: (query: string) => Promise<KimitoClerkUserLite[]>;
  now: () => number;
};

export type KimitoSuggestRemoteGate = {
  allowRemote?: () => boolean;
  /** Clerk を読めなかったとき（鍵が無い・問い合わせが失敗した）に呼ぶ。上限で読まなかったときは呼ばない */
  onUnavailable?: () => void;
};

export type KimitoSuggestProfile = {
  id: string;
  clerkUserId?: string;
  name: string;
  username: string;
  profileImage: string;
  followersCount?: number;
  kimitoProfileUrl: string | null;
};

export const KIMITO_SUGGEST_LIMIT = 8;

let clerkClient: ReturnType<typeof createClerkClient> | null = null;

function defaultDeps(): KimitoSuggestDeps | null {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) return null;
  clerkClient ??= createClerkClient({ secretKey });
  const clerk = clerkClient;
  return {
    listByQuery: async (query) => {
      const res = (await clerk.users.getUserList({ query, limit: 20 })) as unknown as
        | { data?: KimitoClerkUserLite[] }
        | KimitoClerkUserLite[];
      return Array.isArray(res) ? res : (res.data ?? []);
    },
    now: Date.now,
  };
}

/** 候補検索のクエリを整える。2文字未満・長すぎ・制御文字は null */
export function normalizeSuggestQuery(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let s = input.trim();
  const urlMatch = s.match(
    /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]+)/i,
  );
  if (urlMatch) s = urlMatch[1];
  s = s.replace(/^[@＠]+/, "");
  if (s.length < 2 || s.length > 32) return null;
  if (/[\u0000-\u001f\u007f]/.test(s)) return null;
  return s;
}

/** 1人分を候補形にする。出せない人は null */
export function toPublicSuggestProfile(
  cu: KimitoClerkUserLite,
  handle: string,
  now: Date,
): KimitoSuggestProfile | null {
  const key = handle.toLowerCase();
  const x = (cu.externalAccounts ?? []).find((a) => {
    if (!isXProvider(a.provider)) return false;
    const status = a.verification?.status;
    if (status && status !== "verified") return false;
    return a.username?.replace(/^@/, "").toLowerCase() === key;
  });
  if (!x?.username) return null;
  if (!isKimitoPagePublic(cu.publicMetadata)) return null;
  const username = normalizeXUsername(x.username);
  if (!username) return null;
  const name =
    [x.firstName, x.lastName].filter(Boolean).join(" ").trim() ||
    [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim() ||
    username;
  const rawImage = x.imageUrl || cu.imageUrl || "";
  const followers = readKimitoFollowers(cu.publicMetadata, now);
  return {
    id: x.providerUserId || "",
    ...(cu.id ? { clerkUserId: cu.id } : {}),
    name,
    username,
    profileImage: normalizeTwitterAvatarUrl(rawImage) ?? rawImage,
    ...(followers ? { followersCount: followers.count } : {}),
    kimitoProfileUrl: kimitoProfileHref(username),
  };
}

/** Clerk 利用者から、公開してよい X 連携を全部出す */
export function listPublicSuggestProfiles(
  cu: KimitoClerkUserLite,
  now: Date,
): KimitoSuggestProfile[] {
  const out: KimitoSuggestProfile[] = [];
  const seen = new Set<string>();
  for (const a of cu.externalAccounts ?? []) {
    if (!isXProvider(a.provider) || !a.username) continue;
    const handle = a.username.replace(/^@/, "");
    const key = handle.toLowerCase();
    if (seen.has(key)) continue;
    const profile = toPublicSuggestProfile(cu, handle, now);
    if (!profile) continue;
    seen.add(key);
    out.push(profile);
  }
  return out;
}

/**
 * kimito.link の登録者から、打っている文字に合う候補を出す（無料。X API は呼ばない）。
 */
export async function searchKimitoSuggestProfiles(
  rawQuery: string,
  deps?: KimitoSuggestDeps | null,
  gate: KimitoSuggestRemoteGate = {},
): Promise<KimitoSuggestProfile[]> {
  const q = normalizeSuggestQuery(rawQuery);
  if (!q) return [];
  const resolved = deps === undefined ? defaultDeps() : deps;
  if (!resolved) {
    gate.onUnavailable?.();
    return [];
  }
  if (gate.allowRemote && !gate.allowRemote()) return [];
  const qLower = q.toLowerCase();
  let list: KimitoClerkUserLite[] = [];
  try {
    list = await resolved.listByQuery(q);
  } catch (err) {
    console.warn(
      "[kimito-x-suggest] failed:",
      err instanceof Error ? err.message : "unknown",
    );
    gate.onUnavailable?.();
    return [];
  }
  const now = new Date(resolved.now());
  const out: KimitoSuggestProfile[] = [];
  const seen = new Set<string>();
  for (const cu of list) {
    for (const profile of listPublicSuggestProfiles(cu, now)) {
      const key = profile.username.toLowerCase();
      if (seen.has(key)) continue;
      if (!key.includes(qLower) && !profile.name.toLowerCase().includes(qLower)) continue;
      seen.add(key);
      out.push(profile);
      if (out.length >= KIMITO_SUGGEST_LIMIT) return out;
    }
  }
  return out;
}
