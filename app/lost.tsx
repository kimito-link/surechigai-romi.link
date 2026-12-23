/**
 * app/lost.tsx — 忘れ物さがし（2026-12-23 りんくさん）。
 * 中身は components/lost/lost-search-screen.tsx、仕様は modules/encounter/core/lost-item.ts。
 *
 * ★iOS でも出してよい（課金・プレミアムの文言を含まない。位置は既存の手動チェックインの足あとだけ）。
 * ★tRPC フックは認証済み＆tRPC 準備済みのときだけマウントする（app/review.tsx と同じ形）。
 */
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import Head from "expo-router/head";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { color } from "@/theme/tokens";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { LostSearchScreen } from "@/components/lost/lost-search-screen";

export default function LostScreen() {
  const { isAuthenticated, isAuthReady } = useAuth();
  const trpcReady = useTrpcReady();
  const openLoginGuide = useLoginGuide();

  return (
    <ScreenContainer style={{ backgroundColor: color.bg }} edges={["top", "bottom"]} nativeTitle="忘れ物さがし">
      {Platform.OS === "web" ? (
        <Head>
          <title>忘れ物さがし｜君斗りんくのすれ違ひ通信</title>
        </Head>
      ) : null}
      {!isAuthReady ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={color.accentPrimary} />
      ) : !isAuthenticated ? (
        <View style={{ padding: 24, gap: 12, alignItems: "center" }}>
          <Text style={{ fontSize: 16, color: color.textPrimary, fontWeight: "700", textAlign: "center" }}>
            ログインすると、自分の足あとから忘れ物をさがせます
          </Text>
          <Pressable
            onPress={() => openLoginGuide()}
            style={({ pressed }) => [
              {
                minHeight: 44,
                paddingHorizontal: 20,
                borderRadius: 8,
                justifyContent: "center",
                backgroundColor: color.accentPrimary,
              },
              pressed && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
          >
            <Text style={{ color: color.textOnAccent, fontSize: 15, fontWeight: "800" }}>ログインする</Text>
          </Pressable>
        </View>
      ) : trpcReady ? (
        <LostSearchScreen />
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} color={color.accentPrimary} />
      )}
    </ScreenContainer>
  );
}
