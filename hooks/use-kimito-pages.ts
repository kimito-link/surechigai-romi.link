/**
 * 一覧に出す人の kimito.link の公開ページの有無を、名前の並びで1回だけ聞く（React Query でキャッシュ）。
 * 人の表示ルール（りんく 2026-12-23 20:07 JST）: 札を押すと kimito.link のページ、無い人はアプリの中のプロフィール。
 *
 * - 答えは { 小文字の名前: boolean }。聞けなかった名前は入らない（＝まだ分からない → hasKimitoPage は undefined）。
 * - Map ではなく素のオブジェクトで持つ（クエリの永続化は JSON なので Map は空になる）。
 * - kimito.link 側の口が無い・落ちている・CSP で止まる、のどれでも「分からない」になるだけで画面は壊れない。
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchKimitoPages, normalizeXUsername } from "@/lib/x/person-link";

const ONE_HOUR = 60 * 60 * 1000;

export function useKimitoPages(usernames: readonly (string | null | undefined)[]) {
  const names = useMemo(
    () =>
      [
        ...new Set(
          usernames
            .map(normalizeXUsername)
            .filter((u): u is string => Boolean(u))
            .map((u) => u.toLowerCase()),
        ),
      ].sort(),
    [usernames],
  );
  const query = useQuery({
    queryKey: ["kimito-public-page", names.join(",")],
    queryFn: async () => Object.fromEntries(await fetchKimitoPages(names)) as Record<string, boolean>,
    enabled: names.length > 0,
    staleTime: ONE_HOUR,
    gcTime: ONE_HOUR,
    retry: false,
  });
  const pages = query.data;
  /** その人の hasKimitoPage（true / false / undefined＝まだ分からない） */
  return useMemo(
    () => (username: string | null | undefined): boolean | undefined => {
      const u = normalizeXUsername(username);
      if (!u || !pages) return undefined;
      const v = pages[u.toLowerCase()];
      return typeof v === "boolean" ? v : undefined;
    },
    [pages],
  );
}
