/**
 * kimito.link の認証シートを閉じた・失敗したあとの案内。
 * ログイン処理は持たない。押した先は呼び出し側の login()。
 *
 * 依存は react / react-native と、import を持たない palette だけ。
 * auth-providers や Clerk は import しない（clerk-sign-in のチャンク事故を避ける）。
 */
import { useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { palette } from "@/theme/tokens/palette";
import {
  nextKimitoSheetNotice,
  type KimitoSheetResult,
} from "@/lib/auth/kimito-sheet-result";

const CANCELLED_HEADING = "ログインはまだ完了していません。";
const FAILED_HEADING = "ログインを完了できませんでした。";
const BODY = "もう一度押すか、ほかの方法で入れます。";

/*
 * 案内の状態はモジュールに1つだけ持つ。
 * app/sign-in.tsx は isAuthReady で ClerkMountFallback → ClerkSignIn に差し替えるため、
 * 部品の useState に持つと、シートを開いている間に差し替わった時点で結果が捨てられ案内が出ない。
 */
let current: KimitoSheetResult | null = null;
const listeners = new Set<() => void>();
function setNotice(next: KimitoSheetResult | null) {
  current = next;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const getSnapshot = () => current;

export function useKimitoSheetNotice() {
  const notice = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const settle = (provider: "x" | "apple" | "kimito") => (result: unknown) => {
    const next = nextKimitoSheetNotice(result, provider);
    if (next !== undefined) setNotice(next);
  };
  return { notice, settle, dismiss: () => setNotice(null) };
}

export function KimitoAuthSheetNotice({
  notice,
  onKimito,
  onX,
  onApple,
  onClose,
}: {
  notice: KimitoSheetResult | null;
  onKimito: () => void;
  onX: () => void;
  onApple: () => void;
  onClose: () => void;
}) {
  if (!notice) return null;
  const heading = notice.kind === "failed" ? FAILED_HEADING : CANCELLED_HEADING;
  return (
    <View
      accessibilityRole={notice.kind === "failed" ? "alert" : "summary"}
      style={{
        width: "100%",
        gap: 12,
        padding: 16,
        borderRadius: 8,
        backgroundColor: palette.kimitoBlueSoft,
        borderWidth: 1,
        borderColor: palette.kimitoBorderSoft,
      }}
    >
      <Text style={{ color: palette.gray900, fontSize: 17, fontWeight: "700" }}>{heading}</Text>
      <Text style={{ color: palette.kimitoInkMuted, fontSize: 15, lineHeight: 22 }}>{BODY}</Text>
      <Pressable
        onPress={onKimito}
        accessibilityRole="button"
        accessibilityLabel="もう一度（kimito.link で続ける）"
        style={filledButton(palette.kimitoBlue)}
      >
        <Text style={filledLabel}>もう一度（kimito.link で続ける）</Text>
      </Pressable>
      <Pressable
        onPress={onX}
        accessibilityRole="button"
        accessibilityLabel="X で続ける"
        style={filledButton(palette.xBlack)}
      >
        <Text style={filledLabel}>X で続ける</Text>
      </Pressable>
      <Pressable
        onPress={onApple}
        accessibilityRole="button"
        accessibilityLabel="Apple で続ける"
        style={filledButton(palette.black)}
      >
        <Text style={filledLabel}>Apple で続ける</Text>
      </Pressable>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="閉じる"
        style={{
          backgroundColor: palette.white,
          borderWidth: 1,
          borderColor: palette.kimitoBorderSoft,
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: palette.gray900, fontSize: 16, fontWeight: "700" }}>閉じる</Text>
      </Pressable>
    </View>
  );
}

const filledLabel = {
  color: palette.white,
  fontSize: 16,
  fontWeight: "700" as const,
  textAlign: "center" as const,
};

function filledButton(backgroundColor: string) {
  return {
    backgroundColor,
    borderRadius: 14,
    minHeight: 48,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 16,
    paddingVertical: 12,
  };
}
