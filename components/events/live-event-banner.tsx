/**
 * ホーム（ゲスト／ログイン中）に出す「ライブ中の集まり」の細い帯。
 * ライブ中の公開イベントが1件も無いときは何も描かない（普段のホームは変えない）。
 * 押すと「会場のいま」（app/events.tsx）へ。
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { navigate } from "@/lib/navigation/app-routes";
import MaterialIcons from "@/lib/icons/material-icons";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { color, palette } from "@/theme/tokens";

export function LiveEventBanner() {
  // ゲスト `/` は tRPC Provider が遅れて付く。付く前に useQuery を呼ぶと画面ごと落ちる
  if (!useTrpcReady()) return null;
  return <LiveEventBannerLive />;
}

function LiveEventBannerLive() {
  const { data } = trpc.event.listLive.useQuery(undefined, { staleTime: 60_000, retry: 1 });
  const first = data?.[0];
  if (!first) return null;
  const others = data.length - 1;
  const place = first.venueName ?? first.prefecture;

  return (
    <Pressable
      onPress={() => navigate.toEvents("event_banner")}
      accessibilityRole="link"
      accessibilityLabel={`ライブ中の集まり「${first.title}」の会場のいまを見る`}
      style={({ pressed }) => [styles.bar, pressed && { opacity: 0.85 }]}
      testID="live-event-banner"
    >
      <View style={styles.dot} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          ライブ中: {first.title}
          {others > 0 ? `（ほか${others}件）` : ""}
        </Text>
        {place ? (
          <Text style={styles.sub} numberOfLines={1}>
            {place}・会場のいまを見る
          </Text>
        ) : null}
      </View>
      <MaterialIcons name="chevron-right" size={20} color={color.accentPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.kimitoOrangeBorder,
    backgroundColor: palette.kimitoOrangeSoft,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.kimitoOrange },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: "700", color: color.textPrimary },
  sub: { fontSize: 12, color: color.textSecondary },
});
