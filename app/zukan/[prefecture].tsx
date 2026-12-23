/**
 * 都道府県別クリエイター一覧
 * /zukan/[prefecture] — 県をタップすると「参加しているクリエイター」一覧へ。
 */
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useMemo } from "react";
import MaterialIcons from "@/lib/icons/material-icons";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { InlineLoginPrompt } from "@/components/molecules/inline-login-prompt";
import { PrefectureCreatorCard } from "@/components/molecules/prefecture-creator-card";
import { BrandLoadingScreen } from "@/components/atoms/brand-loading-screen";
import { useReleaseBootWhen } from "@/components/boot/use-release-boot";
import { useAuth } from "@/hooks/use-auth";
import { useKimitoPages } from "@/hooks/use-kimito-pages";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { navigate } from "@/lib/navigation";
import { parseCategories } from "@/modules/encounter/core/category";
import { palette } from "@/theme/tokens";

function Breadcrumb({
  prefName,
  onHome,
  onZukan,
}: {
  prefName: string;
  onHome: () => void;
  onZukan: () => void;
}) {
  return (
    <View style={styles.breadcrumb}>
      <Pressable onPress={onHome} accessibilityRole="link">
        <Text style={styles.breadcrumbLink}>ホーム</Text>
      </Pressable>
      <Text style={styles.breadcrumbSep}> › </Text>
      <Pressable onPress={onZukan} accessibilityRole="link">
        <Text style={styles.breadcrumbLink}>都道府県別</Text>
      </Pressable>
      <Text style={styles.breadcrumbSep}> › </Text>
      <Text style={styles.breadcrumbCurrent}>{prefName}</Text>
    </View>
  );
}

/**
 * 認証プロバイダ chunk の解決待ちの間(app/_layout.tsx のプレースホルダ分岐)は
 * tRPC Provider が存在しないため、trpc.*.useQuery を呼ぶと
 * "Unable to find tRPC Context" で落ちる(enabled:false では防げない)。
 * この画面は直リンクやログイン画面からの戻りで最初に開かれうるので、
 * 公開共有ページ(app/u/[slug].tsx)と同じく useTrpcReady() が true になるまで
 * tRPC を叩く PrefectureCreatorsScreenInner をマウントしない。
 */
export default function PrefectureCreatorsScreen() {
  const trpcReady = useTrpcReady();
  useReleaseBootWhen(trpcReady);
  if (!trpcReady) {
    return (
      <ScreenContainer containerClassName="bg-background" showFooter={false}>
        <BrandLoadingScreen />
      </ScreenContainer>
    );
  }
  return <PrefectureCreatorsScreenInner />;
}

function PrefectureCreatorsScreenInner() {
  const { prefecture } = useLocalSearchParams<{ prefecture: string }>();
  const { isAuthenticated, isAuthReadyForUI } = useAuth();
  // ★ログインの確認が終わるまでは未ログイン向けの案内を出さない（2026-12-23。確認中に「はじめる」が一瞬出ていた）。
  const showGuestPrompt = isAuthReadyForUI && !isAuthenticated;

  const prefName = typeof prefecture === "string" ? prefecture : prefecture?.[0] ?? "";

  const { data, isFetching, refetch, isLoading } = trpc.zukan.creatorsByPrefecture.useQuery(
    { prefecture: prefName },
    { enabled: !!prefName },
  );

  /**
   * 閲覧者自身の属性。一致したチップだけを強調するために使う。
   * ★ゲストでは引かない（未ログインでは強調する相手が居ない）。
   * ★useAuth().user は lib/_core/auth の独自型で categories を持たないので、
   *   auth.me（users テーブル行）から読む。
   */
  const meQuery = trpc.auth.me.useQuery(undefined, { enabled: isAuthenticated });
  const viewerCategories = parseCategories(meQuery.data?.categories);

  const creators = data?.creators ?? [];
  const count = creators.length;
  const liveCount = creators.filter((c) => c.isLive).length;
  // 人の札の行き先（kimito.link の公開ページがあるか）を一覧の人でまとめて1回聞く。
  const creatorHandles = useMemo(() => creators.map((c) => c.twitterHandle), [creators]);
  const kimitoPageOf = useKimitoPages(creatorHandles);

  const onRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const goHome = useCallback(() => {
    navigate.toHome();
  }, []);

  const goZukan = useCallback(() => {
    navigate.toZukanTab();
  }, []);

  const openTrail = useCallback((shareSlug: string) => {
    navigate.toPublicTrail(shareSlug);
  }, []);

  if (!prefName) {
    return (
      <ScreenContainer containerClassName="bg-background">
        <View style={styles.centered}>
          <Text style={styles.errorText}>都道府県が指定されていません</Text>
          <Pressable onPress={goZukan} style={styles.outlineBtn}>
            <Text style={styles.outlineBtnText}>都道府県別一覧に戻る</Text>
          </Pressable>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      containerClassName="bg-background"
      headerProps={{ showLoginButton: showGuestPrompt }}
    >
      {showGuestPrompt ? (
        <View style={styles.loginPromptWrap}>
          <InlineLoginPrompt headline="あなたの記録も、この都道府県に残せます" />
        </View>
      ) : null}

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={isFetching} onRefresh={onRefresh} tintColor={palette.kimitoBlue} />
        }
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.page}>
          <Breadcrumb prefName={prefName} onHome={goHome} onZukan={goZukan} />

          <Text style={styles.pageTitle} accessibilityRole="header">
            {prefName} で参加しているクリエイター
          </Text>

          <Text style={styles.pageDescription}>
            これまでに「君斗りんくのすれ違ひ通信」で{prefName}
            を訪れたことのある方の一覧です。転勤や旅行で一時的にいらした方も含まれます。
          </Text>

          <View style={styles.countRow}>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>登録 {count} 人</Text>
            </View>
            {liveCount > 0 ? (
              <View style={[styles.countBadge, styles.liveCountBadge]}>
                <View style={styles.liveDot} />
                <Text style={styles.liveCountText}>いま {liveCount} 人オンライン</Text>
              </View>
            ) : null}
          </View>

          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={palette.kimitoBlue} />
              <Text style={styles.loadingText}>読み込み中…</Text>
            </View>
          ) : count > 0 ? (
            <View style={styles.list}>
              {creators.map((c) => (
                <PrefectureCreatorCard
                  key={c.userId}
                  creator={c}
                  onPress={openTrail}
                  viewerCategories={viewerCategories}
                  hasKimitoPage={kimitoPageOf(c.twitterHandle)}
                />
              ))}
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <MaterialIcons name="person-off" size={40} color="#9CA3AF" />
              <Text style={styles.emptyText}>
                まだ{prefName}に記録があるクリエイターはいません
              </Text>
            </View>
          )}

          <View style={styles.footerActions}>
            <Pressable
              onPress={goZukan}
              style={({ pressed }) => [styles.outlineBtn, pressed && styles.btnPressed]}
              accessibilityRole="button"
            >
              <MaterialIcons name="arrow-back" size={18} color="#374151" />
              <Text style={styles.outlineBtnText}>都道府県別一覧に戻る</Text>
            </Pressable>

            <Pressable
              onPress={goHome}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>ダッシュボードへ</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  loginPromptWrap: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: "#FAFAFA",
    paddingBottom: 48,
  },
  page: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  breadcrumb: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 28,
  },
  breadcrumbLink: {
    fontSize: 13,
    color: palette.kimitoBlue,
    fontWeight: "600",
  },
  breadcrumbSep: {
    fontSize: 13,
    color: "#9CA3AF",
  },
  breadcrumbCurrent: {
    fontSize: 13,
    color: "#374151",
    fontWeight: "600",
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
    lineHeight: 38,
    marginBottom: 16,
  },
  pageDescription: {
    fontSize: 15,
    lineHeight: 24,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: 20,
  },
  countBadge: {
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  countRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginBottom: 24,
  },
  liveCountBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderColor: "#FCA5A5",
    backgroundColor: "#FFFBFB",
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
  },
  liveCountText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
  },
  countBadgeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  list: {
    gap: 10,
    marginBottom: 32,
  },
  footerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginTop: 8,
  },
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#FFFFFF",
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
  },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 10,
    backgroundColor: palette.kimitoOrange,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  btnPressed: {
    opacity: 0.9,
  },
  loadingWrap: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: "#6B7280",
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 12,
    marginBottom: 24,
  },
  emptyText: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 22,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  errorText: {
    fontSize: 15,
    color: "#6B7280",
  },
});
