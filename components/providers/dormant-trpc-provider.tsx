import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { type ReactNode, useState } from "react";
import type { AppRouter } from "@/server/routers";
import { trpc } from "@/lib/trpc";
import { TrpcReadyProvider } from "@/lib/trpc-ready-context";

/**
 * 「本物の tRPC Provider がまだ無い窓」で使う、通信しない tRPC Provider。
 *
 * ★2026-12-05（夜の自動巡回 web-ios-android #232-#234 / #245-#249 / #282-#285）:
 *   ゲストシェル（/zukan/◯◯ など）から /visit・/nearby のような非ゲストルートへ
 *   クライアント遷移すると、RootLayout の appContent が「認証プロバイダ chunk 解決待ち」の
 *   プレースホルダ分岐に切り替わる。以前はこの分岐とゲスト `/` の defer 窓で
 *   `TrpcReadyProvider value={false}` だけを配り、tRPC Context そのものは無かった。
 *   そのため useTrpcReady() でゲートしていないコンポーネント（ヘッダー・画面本体）が
 *   `trpc.*.useQuery` を呼んだ瞬間に "Unable to find tRPC Context" で App 全体が落ちていた。
 *   画面ごとにゲートを足す方式は、新しい画面・部品が増えるたびに同じ穴が開く。
 *
 * 根本対策: どの分岐でも tRPC Context をいつも存在させる。この窓では
 *   - リンクは一切通信せず、応答も返さない（クエリは読み込み中のまま待つ）
 *   - TrpcReadyProvider は従来どおり false（ゲート済みの部品の挙動は変わらない）
 * 本物の Provider（PublicWebProviders / ClerkRootProvider）が来たら、親の型が変わるので
 * 子は再マウントされ、そこで改めて本物のクエリが走る（既存の構造どおり）。
 */
const dormantLink: TRPCLink<AppRouter> = () => () =>
  observable(() => {
    // 何も emit しない＝通信もエラーも起こさない。購読解除時に片づける物も無い。
    return () => {};
  });

export function DormantTrpcProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
          mutations: { retry: false },
        },
      }),
  );
  const [trpcClient] = useState(() => trpc.createClient({ links: [dormantLink] }));

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <TrpcReadyProvider value={false}>{children}</TrpcReadyProvider>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
