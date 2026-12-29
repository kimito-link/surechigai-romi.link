/**
 * サインイン共通レイアウト（kimitolink AuthPageShell 準拠）。
 * モバイル: CTA ファースト / lg 以上: 左説明・右 Clerk の2カラム。
 */
import { LinearGradient } from "expo-linear-gradient";
import Head from "expo-router/head";
import { ReactNode, useSyncExternalStore } from "react";
import { Dimensions, Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeSubpageBar } from "@/components/molecules/native-subpage-bar";
import { AuthPageIntro } from "@/components/auth/auth-page-intro";
import { AuthRedirectNotice } from "@/components/auth/auth-redirect-notice";
import { AuthSupportNotice } from "@/components/auth/auth-support-notice";
import { AutoXReturnNotice } from "@/components/auth/auto-x-return-notice";
import { InAppBrowserNotice } from "@/components/auth/in-app-browser-notice";
import { SignInAuthHandoffOverlay } from "@/components/auth/sign-in-auth-handoff-overlay";
import { authProvidersHeadline, isAppleLoginEnabled } from "@/lib/auth-providers";
import { palette } from "@/theme/tokens";

type AuthPageShellProps = {
  variant: "sign-in" | "sign-up";
  children: ReactNode;
};

function AuthClerkCard({ variant, children }: { variant: "sign-in" | "sign-up"; children: ReactNode }) {
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 448,
        borderRadius: 32,
        borderWidth: 1,
        borderColor: "rgba(0,66,123,0.15)",
        backgroundColor: "rgba(255,255,255,0.95)",
        overflow: "hidden",
        shadowColor: palette.kimitoBlue,
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      <View
        style={{
          backgroundColor: palette.kimitoBlueSoft,
          paddingHorizontal: 16,
          paddingVertical: 12,
          alignItems: "center",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              backgroundColor: "#D1FAE5",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#047857", fontSize: 12, fontWeight: "800" }}>✓</Text>
          </View>
          <Text
            style={{
              color: palette.kimitoBlue,
              fontSize: 14,
              fontWeight: "800",
              textAlign: "center",
            }}
          >
            {authProvidersHeadline(variant)}
          </Text>
        </View>
        <Text
          style={{
            marginTop: 6,
            // 12px の文字。ブランド色 #DD6500 はカード地で 2.98＝AA 未達のため文字用の派生色。
            color: palette.kimitoOrangeText,
            fontSize: 12,
            fontWeight: "800",
          }}
        >
          下のボタンを押すだけ ↓
        </Text>
      </View>
      <View style={{ padding: 14 }}>{children}</View>
    </View>
  );
}


function subscribeWindowWidth(onChange: () => void): () => void {
  const sub = Dimensions.addEventListener("change", onChange);
  return () => sub.remove();
}

export function AuthPageShell({ variant, children }: AuthPageShellProps) {
  const { width: nativeWidth } = useWindowDimensions();
  // ★Web は書き出し（SSR）と最初の描画で幅 0 にそろえ、そのあと本当の幅で描き直す（#418 対策。
  //   hooks/use-window-dimensions.ts と同じ考え方。この画面は新しいモジュールの import を足さない決まりなので、
  //   すでに読んでいる react / react-native の中だけで書く）。
  const webWidth = useSyncExternalStore(
    subscribeWindowWidth,
    () => Dimensions.get("window").width,
    () => 0,
  );
  const width = Platform.OS === "web" ? webWidth : nativeWidth;
  const isWide = width >= 1024;
  // Apple の可否はここで解決して AuthPageIntro に props で渡す
  // （認証画面のモジュールに import を足すとチャンク分割がずれる地雷があるため）。
  const appleEnabled = isAppleLoginEnabled();
  const insets = useSafeAreaInsets();
  const nativeTopInset = Platform.OS === "web" ? 0 : insets.top;
  // ネイティブは下のホームインジケータ／システムナビ（画面下端）の上で止める。
  // ScrollView の content 末尾余白だけだと、スクロール途中でデモの「ログイン（Sign in）」が
  // 下端に沈んだままになる。枠側に edges=["bottom"] を効かせる。
  const bottomSafeEdges = Platform.OS === "web" ? ([] as const) : (["bottom"] as const);

  return (
    <View style={{ flex: 1 }}>
      {Platform.OS === "web" ? (
        <Head>
          <link rel="preconnect" href="https://clerk.kimito.link" crossOrigin="anonymous" />
          <link rel="preconnect" href="https://x.com" />
          <link rel="dns-prefetch" href="https://api.x.com" />
          <link rel="dns-prefetch" href="https://abs.twimg.com" />
        </Head>
      ) : null}
      <SignInAuthHandoffOverlay />
      {/* ★2026-12-23: iOS/Android のログイン画面には戻る手段が画面端スワイプしか無かった（実機）。
          Web はブラウザの戻るがあるので出さない。 */}
      {Platform.OS !== "web" ? (
        <View style={{ paddingTop: nativeTopInset, backgroundColor: palette.kimitoBlueSoft }}>
          <NativeSubpageBar title={variant === "sign-in" ? "ログイン" : "新規登録"} />
        </View>
      ) : null}
      <LinearGradient
        colors={["rgba(226,237,247,0.8)", "#FFFFFF", "rgba(255,243,232,0.6)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1 }}
      >
        <SafeAreaView edges={bottomSafeEdges} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 16,
              paddingVertical: 32,
              // iOS/Android アプリでは時計・ダイナミックアイランドの下から始める（2026-11-13）
              // ネイティブは上の「戻る」帯が時計の下の余白を持つので、ここでは足さない
              paddingTop: 32,
              // 下端のシステム余白は SafeAreaView が持つ。ここは読みやすさの余白だけ。
              paddingBottom: 48,
              maxWidth: 1152,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <View
              style={{
                flexDirection: isWide ? "row" : "column",
                alignItems: isWide ? "flex-start" : "stretch",
                justifyContent: "center",
                gap: isWide ? 48 : 24,
              }}
            >
              {isWide ? (
                <>
                  <View style={{ width: "100%", flex: 1, maxWidth: 576 }}>
                    <AuthPageIntro variant={variant} appleEnabled={appleEnabled} />
                  </View>
                  <View
                    style={{
                      width: "100%",
                      flex: 1,
                      maxWidth: 448,
                      alignSelf: "flex-start",
                      gap: 16,
                    }}
                  >
                    <InAppBrowserNotice />
                    <AutoXReturnNotice />
                    <AuthClerkCard variant={variant}>{children}</AuthClerkCard>
                    <AuthRedirectNotice mode={variant} />
                    <AuthSupportNotice mode={variant} />
                  </View>
                </>
              ) : (
                <>
                  <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", gap: 16 }}>
                    <InAppBrowserNotice />
                    <AutoXReturnNotice />
                    <AuthClerkCard variant={variant}>{children}</AuthClerkCard>
                    <AuthRedirectNotice mode={variant} />
                    <AuthSupportNotice mode={variant} />
                  </View>
                  <View style={{ width: "100%", maxWidth: 576, alignSelf: "center" }}>
                    <AuthPageIntro variant={variant} appleEnabled={appleEnabled} />
                  </View>
                </>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}
