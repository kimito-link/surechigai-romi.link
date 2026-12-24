/**
 * ログアウト・アカウント切り替えのあと、前の人の React Query / tRPC キャッシュを捨てる。
 * 判定は lib/auth/query-cache-owner.ts。PersistQueryClientProvider の中に置く
 * （保存済みキャッシュの復元が終わる前に捨てると、あとから復元されて戻ってしまうため useIsRestoring を待つ）。
 */
import { useEffect, useRef } from "react";
import { useIsRestoring, useQueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/hooks/use-auth";
import { asyncStoragePersister } from "@/lib/query-persister";
import {
  QUERY_CACHE_GUEST_OWNER,
  QUERY_CACHE_OWNER_KEY,
  decideQueryCacheReset,
} from "@/lib/auth/query-cache-owner";

export function QueryCacheOwnerGuard() {
  const { user, isAuthenticated, isAuthReady } = useAuth();
  const queryClient = useQueryClient();
  const isRestoring = useIsRestoring();
  const currentOwner = isAuthenticated && user?.openId ? user.openId : null;
  // 端末の記録を読むのは最初の1回だけ。以降はメモリ上の値と比べる。
  const ownerRef = useRef<string | null | undefined>(undefined);
  const loadedRef = useRef(false);

  useEffect(() => {
    const isReady = isAuthReady && !isRestoring;
    if (!isReady) return;
    let canceled = false;

    void (async () => {
      let storedOwner = ownerRef.current;
      if (!loadedRef.current) {
        try {
          const raw = await AsyncStorage.getItem(QUERY_CACHE_OWNER_KEY);
          // 記録なし → undefined（誰のものか分からない保存として1度捨てる）、未ログインの記録 → null
          storedOwner = raw === QUERY_CACHE_GUEST_OWNER ? null : raw || undefined;
        } catch {
          storedOwner = undefined;
        }
      }
      if (canceled) return;
      const decision = decideQueryCacheReset({ isReady, currentOwner, storedOwner });
      if (decision.action === "wait") return;
      if (decision.action === "clear") {
        queryClient.clear();
        try {
          await asyncStoragePersister.removeClient();
        } catch {
          /* 保存の削除に失敗しても、メモリ上は捨てたので画面には出ない */
        }
      }
      ownerRef.current = decision.nextOwner;
      loadedRef.current = true;
      try {
        await AsyncStorage.setItem(QUERY_CACHE_OWNER_KEY, decision.nextOwner ?? QUERY_CACHE_GUEST_OWNER);
      } catch {
        /* 記録できなくても次回は「記録なし」として扱うだけ */
      }
    })();

    return () => {
      canceled = true;
    };
  }, [isAuthReady, isRestoring, currentOwner, queryClient]);

  return null;
}
