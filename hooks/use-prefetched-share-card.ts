/**
 * 共有カード（/s/<id>）をシェアボタンより先に作っておくフック（2026-11-14）。
 *
 * 地図カードの描画とアップロードには 2〜6 秒かかる。以前はシェアを押してから作っていたので、
 * X の投稿画面が開くまで待たされ、開いた直後の下書きでもカードが出るのが遅かった。
 * チェックイン完了（やマイページを開いた時点）で先に作っておけば、押した瞬間に
 * 出来上がった /s/<id> で X を開ける。X が下書きで取りに来る画像は保存済みの静的 JPEG。
 *
 * - enabled が false→true になるたびに作り直す（チェックインのたびに新しい場所）
 * - sourceKey（いちばん新しい足あとの id など）が変わったときも作り直す。足あとを消したあとに
 *   消した場所のカードを見せ続けないため（2026-12-29 moto g64y、マイページのシェア前プレビュー）
 * - 作ってから STALE_MS を過ぎたものは使わず、押した時点で作り直す
 * - 先回りが失敗していたら、押した時点でもう一度作る
 * - 先回りはサーバーに prefetch を伝え、地図の描画を最後まで待ってもらう（文字カードにしない）
 * - og:image（自分のドメインの画像）を X を開く前に温める
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { warmOgImageNow } from "@/hooks/use-warm-og-image";

/**
 * 保存済み（Blob）の地図が間に合わず、og:image が /api/og の地図URLそのものになったとき、
 * X を開く前にこちらから一度取得して CDN に載せる。下書きでカードが出るのに間に合わせるため。
 */
const WARM_DYNAMIC_MAP_TIMEOUT_MS = 8000;
/**
 * 押したときに待つ上限。先回り中のカード（地図を最後まで待つ）を受け取ることがあるので、
 * 通常の共有タイムアウト（8秒）より長くする。地図なしのカードで投稿されるより、少し待つ方がよい。
 */
export const SHARE_CARD_TAKE_TIMEOUT_MS = 30_000;
function needsWarm(imageUrl: string | null | undefined): boolean {
  // og:image（/api/s/<id>?img=1 または /api/og）は X を開く前に一度取得して CDN に載せる。
  return !!imageUrl && imageUrl.startsWith("https://");
}

const STALE_MS = 10 * 60 * 1000;

type Prefetched<T> = { promise: Promise<T>; at: number };

/**
 * シェア前プレビュー（components/share/x-share-preview.tsx）に渡す状態（2026-12-01）。
 * 先回りで作ったカードそのもの＝X に載るのと同じ /s/<id> と画像URLを見せる。
 */
export type ShareCardPreview =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; url: string; imageUrl: string | null; areaLabel: string | null }
  /** 足あとが1件も無い＝地図カードを作れない。紺の既定画像を見せず、記録へ案内する（2026-12-10） */
  | { status: "no-location" }
  | { status: "error" };

export function usePrefetchedShareCard(enabled: boolean, sourceKey?: string | number | null) {
  const mutation = trpc.ogp.createShareCard.useMutation();
  const mutateRef = useRef(mutation.mutateAsync);
  mutateRef.current = mutation.mutateAsync;
  type Result = Awaited<ReturnType<typeof mutation.mutateAsync>>;
  const cacheRef = useRef<Prefetched<Result> | null>(null);
  const [preview, setPreview] = useState<ShareCardPreview>({ status: "idle" });

  const start = useCallback((prefetch: boolean): Promise<Result> => {
    const promise = mutateRef.current({ prefetch }).then(async (res) => {
      const og = res.ogImageUrl ?? res.imageUrl;
      if (needsWarm(og)) await warmOgImageNow(og, WARM_DYNAMIC_MAP_TIMEOUT_MS);
      return res;
    });
    const entry = { promise, at: Date.now() };
    cacheRef.current = entry;
    setPreview({ status: "loading" });
    promise.then(
      (res) => {
        if (cacheRef.current !== entry) return;
        if (res.hasLocation === false) {
          setPreview({ status: "no-location" });
          return;
        }
        setPreview({
          status: "ready",
          url: res.url,
          // X が取りに来る og:image と同じ自分のドメインの画像（/api/s/<id>?img=1）を優先して見せる
          imageUrl: res.ogImageUrl ?? res.imageUrl ?? null,
          areaLabel: res.areaLabel ?? null,
        });
      },
      () => {
        if (cacheRef.current === entry) setPreview({ status: "error" });
      },
    );
    // 失敗した先回りは捨てる（押した時点で作り直す）。未処理の reject も防ぐ。
    promise.catch(() => {
      if (cacheRef.current === entry) cacheRef.current = null;
    });
    return promise;
  }, []);

  useEffect(() => {
    if (!enabled) {
      cacheRef.current = null;
      setPreview({ status: "idle" });
      return;
    }
    void start(true).catch(() => undefined);
  }, [enabled, sourceKey, start]);

  /** シェアを押したときに呼ぶ。先回りで作ったカードがあればそれを、無ければ今作る。 */
  const take = useCallback((): Promise<Result> => {
    const cached = cacheRef.current;
    if (cached && Date.now() - cached.at < STALE_MS) return cached.promise;
    return start(false);
  }, [start]);

  return { take, preview };
}
