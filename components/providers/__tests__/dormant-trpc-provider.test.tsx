/**
 * 回帰テスト: 「本物の tRPC Provider がまだ無い窓」でも tRPC フックが落ちないこと。
 *
 * 2026-12-05 夜の自動巡回（web-ios-android #232-#234 / #245-#249 / #282-#285）で、
 * /visit・/nearby・/zukan/愛知県 への遷移中に
 * "Unable to find tRPC Context. Did you forget to wrap your App inside `withTRPC` HoC?"
 * で App 全体が ErrorBoundary に落ちていた。原因は RootLayout の認証プロバイダ待ち分岐と
 * ゲスト `/` の defer 窓が `TrpcReadyProvider value={false}` だけを配り、
 * tRPC Context 自体を置いていなかったこと。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
// lib/trpc が読む実行時設定（react-native 経由）は、このテストの対象外なので差し替える。
vi.mock("@/constants/oauth", () => ({ getApiBaseUrl: () => "http://localhost" }));
vi.mock("@/lib/auth-token", () => ({
  getAuthToken: async () => null,
  registerClerkTokenGetter: () => {},
}));

import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { DormantTrpcProvider } from "@/components/providers/dormant-trpc-provider";

const ROOT = path.resolve(__dirname, "../../..");

type Seen = { ready: boolean; status: string; fetchStatus: string };

function UngatedQueryUser({ onRender }: { onRender: (s: Seen) => void }) {
  // useTrpcReady() でゲートしない部品（実際に落ちたヘッダー・画面と同じ書き方）
  const ready = useTrpcReady();
  const q = trpc.auth.me.useQuery(undefined);
  onRender({ ready, status: q.status, fetchStatus: q.fetchStatus });
  return null;
}

describe("DormantTrpcProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Provider 外で tRPC フックを呼ぶと落ちる（前提の確認）", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<UngatedQueryUser onRender={() => {}} />)).toThrow(/tRPC Context/);
  });

  it("窓の中ではフックが落ちず、通信もせず、useTrpcReady は false", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const seen: Seen[] = [];
    render(
      <DormantTrpcProvider>
        <UngatedQueryUser onRender={(s) => seen.push(s)} />
      </DormantTrpcProvider>,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(seen.length).toBeGreaterThan(0);
    const last = seen[seen.length - 1]!;
    expect(last.ready).toBe(false);
    expect(last.status).toBe("pending");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

/**
 * 構造の検査: 「tRPC Context を置かずに TrpcReadyProvider value={false} だけを配る」書き方を
 * 二度と増やさない。false を配ってよいのは DormantTrpcProvider の中だけ。
 */
describe("tRPC Context の無い窓を作らない", () => {
  function listSources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name.startsWith(".") || name === "__tests__") continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) listSources(full, out);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
    }
    return out;
  }

  it("TrpcReadyProvider value={false} は dormant-trpc-provider.tsx 以外に無い", () => {
    const offenders = ["app", "components", "lib", "hooks", "features", "modules"]
      .flatMap((d) => listSources(path.join(ROOT, d)))
      .filter((f) => !f.endsWith(path.join("providers", "dormant-trpc-provider.tsx")))
      .filter((f) => /TrpcReadyProvider\s+value=\{\s*false\s*\}/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});
