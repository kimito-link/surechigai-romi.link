import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "expo-router";
import { shouldDeferTrpcOnGuestWeb } from "@/lib/clerk-public-routes";
import { scheduleAfterWindowLoad } from "@/lib/schedule-after-idle";
import { PublicWebProviders } from "@/components/providers/public-web-providers";
import { DormantTrpcProvider } from "@/components/providers/dormant-trpc-provider";

/**
 * Guest Web シェル用: `/` 初回 paint では tRPC/React Query を読まない。
 * 他タブへ移動したら即 mount。トップに留まる場合は idle prefetch。
 * children（タブ shell 含む）は常にアンマウントしない。
 */
export function GuestWebProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const deferTrpc = shouldDeferTrpcOnGuestWeb(pathname);
  const [idleTrpcReady, setIdleTrpcReady] = useState(false);

  useEffect(() => {
    if (!deferTrpc) return;
    return scheduleAfterWindowLoad(() => {
      setIdleTrpcReady(true);
    });
  }, [deferTrpc]);

  const trpcReady = !deferTrpc || idleTrpcReady;

  if (!trpcReady) {
    // 本物の tRPC Provider がまだ無い窓。Context 不在で `trpc.*.useQuery` が throw しないよう、
    // 通信しない tRPC Provider を置く（useTrpcReady() は従来どおり false）。
    return <DormantTrpcProvider>{children}</DormantTrpcProvider>;
  }

  return <PublicWebProviders>{children}</PublicWebProviders>;
}
