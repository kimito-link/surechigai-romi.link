/**
 * その人の kimito.link 公開プロフィール（https://kimito.link/<名前>/）があるかを確かめる。
 *
 * ★確かめ方は kimito.link 本体（kimitolink-linktree の app/(public)/[username]/page.tsx）と同じ:
 *   共有 Clerk アプリで users.getUserList({ username: [<名前>] }) が見つかり、
 *   publicMetadata.publicPageSettings.visibility が "private" でなければページは出る。
 *   すれ違ひ通信は同じ Clerk アプリ（satellite）を使うので、ここから同じ照会ができる。
 *   kimito.link のページそのものは叩かない（向こうで X の読み取りが走るため）。
 *
 * - 本人の操作なしにページを作ったり公開したりしない（読むだけ）。
 * - 失敗・時間切れは「無い」扱い（押すとアプリの中のプロフィールへ）。表示は止めない。
 * - 同じ名前を何度も聞かないよう、関数の中で 10 分覚えておく。
 */
import { createClerkClient } from "@clerk/backend";
import { kimitoProfileHref, normalizeXUsername } from "../lib/x/person-link.js";

const TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 2500;
const CHUNK = 100;

const memo = new Map<string, { url: string | null; at: number }>();

/** 公開ページの判定（kimito.link 本体と同じ決まり）。テスト用に出しておく。 */
export function isKimitoPagePublic(publicMetadata: unknown): boolean {
  if (!publicMetadata || typeof publicMetadata !== "object") return true;
  const settings = (publicMetadata as Record<string, unknown>).publicPageSettings;
  if (!settings || typeof settings !== "object") return true;
  return (settings as Record<string, unknown>).visibility !== "private";
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(null);
      },
    );
  });
}

/**
 * @ID の一覧 → 小文字の @ID ごとの kimito.link 公開ページ URL（無ければ null）。
 */
export async function lookupKimitoPublicPages(
  rawHandles: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const now = Date.now();
  const need: string[] = [];
  for (const raw of rawHandles) {
    const h = normalizeXUsername(raw)?.toLowerCase();
    if (!h || out.has(h)) continue;
    const hit = memo.get(h);
    if (hit && now - hit.at < TTL_MS) {
      out.set(h, hit.url);
    } else {
      out.set(h, null);
      need.push(h);
    }
  }
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (need.length === 0 || !secretKey) return out;

  const clerk = createClerkClient({ secretKey });
  for (let i = 0; i < need.length; i += CHUNK) {
    const chunk = need.slice(i, i + CHUNK);
    const page = await withTimeout(
      clerk.users.getUserList({ username: chunk, limit: CHUNK }),
      TIMEOUT_MS,
    );
    if (!page) continue; // 失敗・時間切れは覚えない（次の表示でもう一度聞く）
    const found = new Map<string, string | null>();
    for (const u of page.data) {
      const name = normalizeXUsername(u.username)?.toLowerCase();
      if (!name) continue;
      found.set(name, isKimitoPagePublic(u.publicMetadata) ? kimitoProfileHref(name) : null);
    }
    for (const h of chunk) {
      const url = found.get(h) ?? null;
      out.set(h, url);
      memo.set(h, { url, at: now });
    }
  }
  return out;
}
