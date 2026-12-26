/**
 * kimito.link の認証セッションを閉じた・終わらなかったとき、画面に出す結果。
 * ticket も戻り URL も載せない（ログや state に秘密を残さない）。
 */
export type KimitoSheetResult = {
  kind: "cancelled" | "failed";
  method: "kimito";
};

/**
 * expo-web-browser の type。
 * cancel / dismiss はシートを閉じた（X に横取りされたあとに閉じた、も含む）。
 * locked / opened など success 以外の残りは、ログインが完了していない失敗。
 */
export function kimitoSheetResultFromSessionType(type: string): KimitoSheetResult {
  if (type === "cancel" || type === "dismiss") {
    return { kind: "cancelled", method: "kimito" };
  }
  return { kind: "failed", method: "kimito" };
}

export function isKimitoSheetResult(value: unknown): value is KimitoSheetResult {
  if (!value || typeof value !== "object") return false;
  const record = value as { kind?: unknown; method?: unknown };
  return (
    (record.kind === "cancelled" || record.kind === "failed") &&
    record.method === "kimito"
  );
}

/**
 * 案内の次の状態。
 * undefined は変えない（X / Apple が従来どおり何も返さないとき）。
 * 余分なフィールド（URL など）は捨てて kind と method だけにする。
 */
export function nextKimitoSheetNotice(
  result: unknown,
  provider: "x" | "apple" | "kimito",
): KimitoSheetResult | null | undefined {
  if (isKimitoSheetResult(result)) {
    return { kind: result.kind, method: "kimito" };
  }
  if (provider === "kimito") return null;
  return undefined;
}
