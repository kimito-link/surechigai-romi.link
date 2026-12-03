/**
 * lib/funnel-track.ts — 画面側から課金ファネルを1件数える（送りっぱなし）。
 *
 * tRPC の React フックを使わず fetch で直接叩く。ゲストは tRPC Provider が遅れて
 * マウントされる経路があり、フックだと画面ごと落ちうるため（app/premium.tsx の注記と同じ理由）。
 * 失敗しても何もしない。値の正規化はサーバー（modules/encounter/core/funnel.ts）が行う。
 */
import { getApiBaseUrl } from "@/constants/oauth";
import type { FunnelStep } from "@/modules/encounter/core/funnel";

export function trackFunnel(step: FunnelStep, entry?: string): void {
  try {
    const input = entry ? { step, entry } : { step };
    void fetch(`${getApiBaseUrl()}/api/trpc/funnel.track`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // サーバーは superjson。プレーンな値だけなので { json } で包めば足りる
      body: JSON.stringify({ json: input }),
    }).catch(() => {});
  } catch {
    // 計測の失敗で画面を止めない
  }
}
