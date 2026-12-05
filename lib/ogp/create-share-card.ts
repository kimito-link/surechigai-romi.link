/**
 * シェアボタンのたびに凍結カードを1枚作る。
 * 描画・Blob・DBのどれが失敗しても、都道府県か既定の静的画像URLを返す。
 * カードのタイトルと地図には、記録した場所を詳しく出す（2026-11-14 方針）。
 */
import {
  staticShareCardId,
  staticShareImageUrl,
  buildShareCardTitle,
  APP_ORIGIN,
} from "./share-card-meta.js";
import { toPublicPlace } from "./sanitize-public-place.js";
import { resolveShareDetailedPlace } from "./share-meta.js";

/**
 * 空タブを見たまま待たせない。クライアントの共有タイムアウト（8秒）より短く切る。
 * 地図カードの描画（/api/og、実測 2〜5 秒）を待てるよう 6.5 秒にしている（2026-11-14）。
 */
export const SHARE_CARD_BUDGET_MS = 7000;
/**
 * 先回り（チェックイン完了・マイページ表示の時点）で作るときの予算。
 * ユーザーはまだ待っていないので、地図の描画を最後まで待つ（tRPC 関数の上限 30 秒の内側）。
 */
export const SHARE_CARD_PREFETCH_BUDGET_MS = 20000;
export const SHARE_CARD_PREFETCH_MAP_TIMEOUT_MS = 16000;
export const SHARE_CARD_MAX_IMAGE_BYTES = 300 * 1024;

export type ShareCardRenderInput = {
  label: string | null;
  /**
   * 地図入りカードを描く /api/og の URL（座標は公開用に丸め済み）。
   * あれば地図カードを優先し、取れなければ文字だけのカードに落とす。
   */
  mapImageUrl?: string | null;
  /** 地図の取得を待つ上限。先回りのときだけ長くする。 */
  mapTimeoutMs?: number;
};

export type ShareCardImage = {
  body: Uint8Array;
  contentType: "image/jpeg" | "image/png" | "image/webp";
};

export type FrozenShareCardInput = {
  userId: number;
  address?: string | null;
  area?: string | null;
  prefecture?: string | null;
  handle?: string | null;
  /** 地図入りカードの描画元（/api/og。正確な座標のまま）。 */
  mapImageUrl?: string | null;
  /** 先回りで作る（ユーザーを待たせていない）。地図の描画を長めに待つ。 */
  prefetch?: boolean;
};

export type ShareCardRow = {
  id: string;
  userId: number;
  areaText: string | null;
  title: string;
  imageUrl: string;
};

export type FrozenShareCardDeps = {
  renderImage: (input: ShareCardRenderInput) => Promise<ShareCardImage | null>;
  uploadImage: (id: string, image: ShareCardImage) => Promise<string | null>;
  /** 300KBを超えたときだけ呼ぶ。失敗したら静的画像に落とす。 */
  compressImage?: (image: ShareCardImage) => Promise<ShareCardImage | null>;
  insertCard: (row: ShareCardRow) => Promise<void>;
  newId: () => string;
  origin?: string;
  budgetMs?: number;
  now?: () => number;
};

export type FrozenShareCardResult = {
  id: string;
  url: string;
  areaLabel: string | null;
  imageUrl: string;
  /** /s/<id> の og:image として X が取りに来る URL。保存できなかったときは無い。 */
  ogImageUrl?: string;
  fallback: boolean;
};

function safeHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const handle = raw.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return null;
  return handle;
}

function withDeadline<T>(work: Promise<T>, ms: number): Promise<T | null> {
  if (ms <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function fitsBudget(image: ShareCardImage | null): image is ShareCardImage {
  return !!image && image.body.byteLength > 0 && image.body.byteLength <= SHARE_CARD_MAX_IMAGE_BYTES;
}

export async function createFrozenShareCard(
  input: FrozenShareCardInput,
  deps: FrozenShareCardDeps,
): Promise<FrozenShareCardResult> {
  const origin = deps.origin ?? APP_ORIGIN;
  const budgetMs =
    deps.budgetMs ?? (input.prefetch ? SHARE_CARD_PREFETCH_BUDGET_MS : SHARE_CARD_BUDGET_MS);
  const now = deps.now ?? Date.now;
  const started = now();
  const remaining = () => Math.max(0, budgetMs - (now() - started));

  const place = toPublicPlace({
    address: input.address,
    area: input.area,
    prefecture: input.prefecture,
  });
  // 場所はできるだけ詳しく出す（りんくさんの方針。2026-11-14）。丁目まで出してよい。
  // 都道府県の静的画像を選ぶときだけ toPublicPlace の都道府県判定を使う。
  const areaText =
    resolveShareDetailedPlace({
      area: input.area ?? null,
      prefecture: input.prefecture ?? null,
      address: input.address ?? null,
      lat: null,
      lng: null,
      hasLocation: false,
      zoom: 13,
      recordedAt: null,
    }) ?? place.label;
  const title = buildShareCardTitle(safeHandle(input.handle), areaText);
  const fallbackImage = staticShareImageUrl(place.prefecture, origin);
  const fallbackId = staticShareCardId(place.prefecture);
  const id = deps.newId();

  let imageUrl = fallbackImage;
  let rendered = false;

  const mapImageUrl =
    input.mapImageUrl && input.mapImageUrl.startsWith("https://") ? input.mapImageUrl : null;
  const drawn = await withDeadline(
    deps.renderImage({
      label: areaText,
      mapImageUrl,
      ...(input.prefetch ? { mapTimeoutMs: SHARE_CARD_PREFETCH_MAP_TIMEOUT_MS } : {}),
    }),
    remaining(),
  );
  let image = fitsBudget(drawn) ? drawn : null;
  if (!image && drawn && drawn.body.byteLength > SHARE_CARD_MAX_IMAGE_BYTES && deps.compressImage) {
    const compressed = await withDeadline(deps.compressImage(drawn), remaining());
    if (fitsBudget(compressed)) image = compressed;
  }

  if (image) {
    const uploaded = await withDeadline(
      deps.uploadImage(id, image).catch(() => null),
      remaining(),
    );
    if (uploaded && uploaded.startsWith("https://")) {
      imageUrl = uploaded;
      rendered = true;
    }
  }

  // 保存済みの地図が用意できなかったら、/api/og の地図URLそのものを og:image にする。
  // 都道府県の静的画像や文字カードにはしない（カードはいつも地図＋場所。2026-12-01）。
  // クライアントはこの URL を X を開く前に温める（CDN に載せて下書きに間に合わせる）。
  if (!rendered && mapImageUrl) imageUrl = mapImageUrl;

  const fallbackResult = (): FrozenShareCardResult => ({
    id: fallbackId,
    url: `${origin}/s/${fallbackId}`,
    areaLabel: areaText,
    imageUrl: fallbackImage,
    fallback: true,
  });

  try {
    await deps.insertCard({
      id,
      userId: input.userId,
      areaText,
      title,
      imageUrl,
    });
  } catch {
    return fallbackResult();
  }

  return {
    id,
    url: `${origin}/s/${id}`,
    areaLabel: areaText,
    imageUrl,
    // X が取りに来る og:image と同じ URL（自分のドメインの画像プロキシ）。クライアントはこれを温める。
    ogImageUrl: `${origin}/api/s/${id}?img=1`,
    fallback: !rendered,
  };
}
