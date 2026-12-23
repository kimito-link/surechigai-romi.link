import { useEffect, useState } from "react";
import {
  authView,
  initialAuthState,
  nextAuthState,
  resolveAuthState,
  type AuthStateValue,
} from "@/lib/auth-state/auth-state.mjs";
import { getApiBaseUrl } from "@/constants/oauth";
import { getAuthToken } from "@/lib/auth-token";

/**
 * サーバーの auth.me に聞く fetchMe。殻ごとの違いは「印の渡し方」だけ（Web=Cookie、アプリ=Bearer）をここに閉じ込める。
 * auth.me は未ログインのとき null を返す（200）。部品はこれを signed-out として扱う。
 */
export async function fetchMe({ signal }: { signal?: AbortSignal }) {
  const token = await getAuthToken().catch(() => null);
  const res = await fetch(`${getApiBaseUrl()}/api/trpc/auth.me`, {
    credentials: "include",
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return {
    status: res.status,
    json: async () => {
      const body = await res.json();
      return body?.result?.data?.json ?? null;
    },
  };
}

/** Web・アプリ共通のログイン判定。分からない（確認中・通信失敗）ときはゲストの入口を出さない。 */
export function useViewerAuth() {
  const [state, setState] = useState<AuthStateValue>(initialAuthState);
  useEffect(() => {
    let alive = true;
    resolveAuthState({ fetchMe }).then((result) => {
      if (alive) setState((prev) => nextAuthState(prev, result));
    });
    return () => {
      alive = false;
    };
  }, []);
  const view = authView(state);
  return { isAuthenticated: view.showAccount, showGuestCta: view.showGuestCta, state };
}
