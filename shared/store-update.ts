/**
 * 「ストアに新しい版が出たら、古い版のアプリに更新を促す」の判定。副作用なし。
 *
 * ★基準は「ストアで実際に入手できる版」だけ（2026-12-22 りんくさん依頼）。
 *   - iOS: iTunes lookup API。審査中・審査通過待ちの版は載らず、公開された版だけが返る。
 *   - Android: Play の作品ページに埋め込まれた版。審査中の版は載らない。
 *   よって審査員が新しい版を触っている間（ストアはまだ旧版）は案内が出ない。
 *
 * ★取れないときは出さない。ストアの形式が変わって版が読めなくなっても、
 *   誤って「更新して」と言い続けるより、黙るほうが害が小さい。
 */
import { compareKimitoVersions, decideKimitoUpdate } from "../lib/kimito-app-update-core.js";

export type StorePlatform = "ios" | "android";

/** ストアに出ている最新版（取れなければ null） */
export type StoreLatest = {
  ios: string | null;
  android: string | null;
};

/** API の応答。notes は「何が良くなったか」の一言（取れなければ null） */
export type StoreLatestPayload = StoreLatest & {
  notes: { ios: string | null; android: string | null };
};

/**
 * これより古い版は「あとで」を出さずに更新を求める。普段は null（任意の更新）。
 * サーバーの仕様を古い版が壊す変更を出すときだけ、その直前の版を入れる。
 */
export const MINIMUM_SUPPORTED_VERSION: StoreLatest = {
  ios: null,
  android: null,
};

/** 「あとで」を押した版は、この間は出し直さない */
export const UPDATE_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

export const STORE_UPDATE_DISMISSED_KEY = "store_update_dismissed";

export const STORE_LATEST_URL = "https://surechigai.kimito.link/api/app-latest";

const VERSION_RE = /^\d+(?:\.\d+){0,3}$/;

export function normalizeVersion(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return VERSION_RE.test(trimmed) ? trimmed : null;
}

/**
 * a が b より新しければ正、同じなら 0、古ければ負。
 * ★正本はシリーズ共通の lib/kimito-app-update-core.ts（本家から自動同期）。ここは前の名前で使えるようにしているだけ。
 */
export const compareVersions = compareKimitoVersions;

/** iTunes lookup の応答から版を読む（結果が無い＝未公開なら null） */
export function parseItunesLookupVersion(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const results = (payload as { results?: unknown }).results;
  if (!Array.isArray(results) || results.length === 0) return null;
  return normalizeVersion((results[0] as { version?: unknown })?.version);
}

/**
 * Play の作品ページ HTML から版を読む。
 * 「この版について」の値は `[[["1.0.3"]]` の形で埋め込まれている（2026-12-22 確認）。
 */
export function parsePlayPageVersion(html: string): string | null {
  const match = html.match(/\[\[\["(\d+(?:\.\d+){1,3})"\]\]/);
  return match ? normalizeVersion(match[1]) : null;
}

const NOTE_MAX = 40;
const NOTE_SKIP = /^(こまかな|細かな|その他の?)(直し|修正|改善)/;

/**
 * リリースノート（release-notes/CURRENT-ja.txt と同じ形）から「何が良くなったか」の一言を取る。
 * 「・見出し」の行のうち、こまかな直し以外の最初の1つ。見出しが無ければ最初の行。
 */
export function releaseNoteHeadline(notes: unknown): string | null {
  if (typeof notes !== "string") return null;
  const lines = notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ""))
    .filter((line) => line.length > 0);
  const headlines = lines
    .filter((line) => /^[・•\-*]/.test(line))
    .map((line) => line.replace(/^[・•\-*]\s*/, ""))
    .filter((line) => line.length > 0 && !NOTE_SKIP.test(line));
  const picked = headlines[0] ?? lines[0];
  if (!picked) return null;
  return picked.length > NOTE_MAX ? `${picked.slice(0, NOTE_MAX - 1)}…` : picked;
}

function readNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > NOTE_MAX || /[<>]/.test(trimmed)) return null;
  return trimmed;
}

export function readStoreLatest(payload: unknown): StoreLatestPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { ok?: unknown; ios?: unknown; android?: unknown; notes?: unknown };
  if (body.ok !== true) return null;
  const notes = (body.notes && typeof body.notes === "object" ? body.notes : {}) as {
    ios?: unknown;
    android?: unknown;
  };
  return {
    ios: normalizeVersion(body.ios),
    android: normalizeVersion(body.android),
    notes: { ios: readNote(notes.ios), android: readNote(notes.android) },
  };
}

export type Dismissed = { version: string; at: number } | null;

export function readDismissed(raw: string | null): Dismissed {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; at?: unknown };
    const version = normalizeVersion(parsed.version);
    if (!version || typeof parsed.at !== "number") return null;
    return { version, at: parsed.at };
  } catch {
    return null;
  }
}

export type StoreUpdateDecision =
  | { show: false }
  | { show: true; latest: string; force: boolean };

export function decideStoreUpdate(input: {
  current: string | null | undefined;
  latest: string | null | undefined;
  minimum: string | null | undefined;
  dismissed: Dismissed;
  now: number;
}): StoreUpdateDecision {
  const current = normalizeVersion(input.current);
  const latest = normalizeVersion(input.latest);
  if (!current || !latest) return { show: false };
  if (compareVersions(latest, current) <= 0) return { show: false };

  const snoozed = Boolean(
    input.dismissed &&
      input.dismissed.version === latest &&
      input.now - input.dismissed.at < UPDATE_SNOOZE_MS,
  );
  // 出すか・必須かの決まりはシリーズ共通（必須は「ストアに最低限の版以上があるとき」だけ）
  const kind = decideKimitoUpdate({
    currentVersion: current,
    storeVersion: latest,
    minimumVersion: normalizeVersion(input.minimum),
    dismissed: snoozed,
  });
  if (kind === "none") return { show: false };
  return { show: true, latest, force: kind === "required" };
}

export function storeUpdateCopy(
  platform: StorePlatform,
  latest: string,
  force: boolean,
  note: string | null = null,
): { title: string; body: string; update: string; later: string } {
  const store = platform === "ios" ? "App Store" : "Google Play";
  const improved = note ? `良くなったこと: ${note}` : "新しい機能や直しが入っています。";
  return {
    title: "新しい版が出ています",
    body: force
      ? `いまの版はもう使えません。${store} で ${latest} に更新してください。\n${improved}`
      : `すれ違ひ通信 ${latest} が ${store} に出ました。\n${improved}`,
    update: "更新する",
    later: "あとで",
  };
}

/** ストアアプリを直接開く URL（開けなければ https の作品ページへ） */
export function storeAppUrl(platform: StorePlatform, ids: { ascAppId: string; playPackageName: string }): string {
  return platform === "ios"
    ? `itms-apps://apps.apple.com/app/id${ids.ascAppId}`
    : `market://details?id=${ids.playPackageName}`;
}

/**
 * ヘッダーの「やること」に残す更新の案内（「あとで」に関係なく、更新するまで出し続ける）。
 * 2026-12-25 りんくさん: 起動時のダイアログだけでは「あとで」で消えて気づけない。
 * ココナラのヘッダーのように、右上のお知らせに赤い印を付け、押すと一覧に出す。
 */
export type PendingStoreUpdate = {
  platform: StorePlatform;
  current: string;
  latest: string;
  note: string | null;
  force: boolean;
};

export function pendingStoreUpdate(input: {
  platform: StorePlatform | null;
  current: string | null | undefined;
  latest: string | null | undefined;
  note: string | null;
  minimum: string | null | undefined;
}): PendingStoreUpdate | null {
  if (!input.platform) return null;
  const current = normalizeVersion(input.current);
  const latest = normalizeVersion(input.latest);
  if (!current || !latest || compareVersions(latest, current) <= 0) return null;
  // 右上の「やること」は「あとで」に関係なく出し続ける（dismissed は渡さない）
  const kind = decideKimitoUpdate({
    currentVersion: current,
    storeVersion: latest,
    minimumVersion: normalizeVersion(input.minimum),
  });
  if (kind === "none") return null;
  return {
    platform: input.platform,
    current,
    latest,
    note: input.note,
    force: kind === "required",
  };
}

export function pendingUpdateTodoCopy(update: PendingStoreUpdate): {
  title: string;
  body: string;
  action: string;
} {
  const store = update.platform === "ios" ? "App Store" : "Google Play";
  const improved = update.note ? `良くなったこと: ${update.note}` : "新しい機能や直しが入っています。";
  return {
    title: "すれ違ひ通信をバージョンアップしてください",
    body: `${store} に ${update.latest} が出ています（いまは ${update.current}）。\n${improved}`,
    action: "更新する",
  };
}
