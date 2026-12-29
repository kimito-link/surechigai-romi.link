/**
 * ヘッダーの「居場所ON」バッジ。tRPC `settings.get` を取得する必要があるため、
 * hook 呼び出しを AppHeader 本体から隔離している。
 *
 * ゲスト `/` は tRPC Provider を window load + idle まで mount しない
 * （guest-web-providers.tsx の defer 境界）。この窓の間 useQuery を呼ぶと
 * Context 不在で throw する（`enabled: false` では防げない）ため、
 * useTrpcReady() が false の間はこのコンポーネント自体を描画しない。
 */
import { View, Text, Pressable, StyleSheet } from "react-native";
import { navigate } from "@/lib/navigation";
import { trpc } from "@/lib/trpc";
import { palette } from "@/theme/tokens";
import { useTrpcReady } from "@/lib/trpc-ready-context";

type LivePresenceBadgeProps = {
  /** ログイン状態が確定し、ユーザーが存在するときだけ true */
  enabled: boolean;
};

export function LivePresenceBadge({ enabled }: LivePresenceBadgeProps) {
  const trpcReady = useTrpcReady();
  if (!trpcReady) return null;
  return <LivePresenceBadgeInner enabled={enabled} />;
}

function LivePresenceBadgeInner({ enabled }: LivePresenceBadgeProps) {
  const { data: settings } = trpc.settings.get.useQuery(undefined, {
    enabled,
    staleTime: 30_000,
  });

  // 読み込み前は何も出さない（一瞬「OFF」を見せない）。
  // 2026-12-29: OFF のときも灰色で出し、押すとマイページ上部の居場所カードへ（OFF だと入口が見えなかった）。
  if (!settings) return null;
  const on = !!settings.livePresenceEnabled;

  return (
    <Pressable
      onPress={() => navigate.toMypageTab()}
      accessibilityRole="button"
      accessibilityLabel={on ? "居場所をリアルタイム公開中。押すと切り替え画面へ" : "居場所は公開していません。押すと切り替え画面へ"}
      hitSlop={6}
      style={({ pressed }) => [styles.liveBadge, !on && styles.offBadge, pressed && { opacity: 0.7 }]}
      testID="header-live-presence-badge"
    >
      <View style={[styles.liveDot, !on && styles.offDot]} />
      <Text style={[styles.liveBadgeText, !on && styles.offText]}>{on ? "居場所ON" : "居場所OFF"}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.kimitoOrangeText,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.kimitoOrangeText,
  },
  liveBadgeText: {
    color: palette.kimitoOrangeText,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  offBadge: { borderColor: palette.gray600 },
  offDot: { backgroundColor: palette.gray600 },
  offText: { color: palette.gray800 },
});
