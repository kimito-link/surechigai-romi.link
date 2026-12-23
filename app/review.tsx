/**
 * app/review.tsx — 年間ふり返り「〇〇年の足あと」。
 *
 * 課金導線の設計案（2026-12-03）の Phase 0。ここは**無料**で、課金の案内は置かない。
 * 足あとが溜まった実感を見せ、X にシェアしてもらう（＝作品そのものを広告にする, CPA 側）。
 * のちに有料の「全部のふり返り」を足すときも、この無料の要約は無料のまま残す。
 *
 * ★iOS でも出してよい（課金・プレミアムの文言を一切含まないため。PR #123 の制約に触れない）。
 * ★数字と場所は正確に出す。丸めない・ぼかさない（CLAUDE.md 設計原則1、りんくさん 2026-11-14）。
 * ★tRPC フックは認証済み＆tRPC 準備済みのときだけマウントする子（ReviewBody）で呼ぶ。
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { navigate } from "@/lib/navigation/app-routes";
import Head from "expo-router/head";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { trpc } from "@/lib/trpc";
import { color } from "@/theme/tokens";
import { ScreenContainer } from "@/components/organisms/screen-container";
import MaterialIcons from "@/lib/icons/material-icons";
import { APP_ORIGIN } from "@/lib/site-urls";
import { prepareSharePopup, closePreparedSharePopup, shareToTwitter, withShareTimeout } from "@/lib/share";
import { trackFunnel } from "@/lib/funnel-track";
import { buildYearReviewShareText, jstYear, type YearReview } from "@/modules/encounter/core/year-review";

const MONTH_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
/** この年より前は選ばせない（サービス開始年） */
const FIRST_YEAR = 2026;

export default function ReviewScreen() {
  const { isAuthenticated, isAuthReady } = useAuth();
  const trpcReady = useTrpcReady();
  const openLoginGuide = useLoginGuide();

  return (
    <ScreenContainer style={{ backgroundColor: color.bg }} edges={["top", "bottom"]} nativeTitle="ふり返り">
      {Platform.OS === "web" ? (
        <Head>
          <title>ふり返り｜君斗りんくのすれ違ひ通信</title>
        </Head>
      ) : null}
      {!isAuthReady ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={color.accentPrimary} />
      ) : !isAuthenticated ? (
        <View style={{ padding: 24, gap: 12, alignItems: "center" }}>
          <Text style={{ fontSize: 16, color: color.textPrimary, fontWeight: "700" }}>
            ログインすると、今年の足あとをふり返れます
          </Text>
          <Pressable
            onPress={() => openLoginGuide()}
            style={({ pressed }) => [ctaStyle, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            <Text style={ctaTextStyle}>ログインする</Text>
          </Pressable>
        </View>
      ) : trpcReady ? (
        <ReviewBody />
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} color={color.accentPrimary} />
      )}
    </ScreenContainer>
  );
}

function ReviewBody() {
  const params = useLocalSearchParams<{ from?: string; year?: string }>();
  const thisYear = jstYear();
  const parsed = Number(params.year);
  const [year, setYear] = useState(
    Number.isInteger(parsed) && parsed >= FIRST_YEAR && parsed <= thisYear ? parsed : thisYear,
  );
  const query = trpc.zukan.yearReview.useQuery({ year });
  const slugMutation = trpc.ogp.getOrCreateShareSlug.useMutation();
  const [sharing, setSharing] = useState(false);
  const tracked = useRef(false);

  // 閲覧を1回だけ数える。入口（マイページのタイル等）は ?from= で受け取る
  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    trackFunnel("review_view", typeof params.from === "string" ? params.from : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const review = query.data?.review ?? null;

  const onShare = useCallback(async () => {
    if (!review || sharing) return;
    setSharing(true);
    // Web はポップアップブロック回避のため、await より前に窓を開けておく
    const popup = Platform.OS === "web" ? prepareSharePopup() : null;
    try {
      const { slug } = await withShareTimeout(slugMutation.mutateAsync());
      const shared = await shareToTwitter(buildYearReviewShareText(review), `${APP_ORIGIN}/u/${slug}`, ["すれ違ひ通信"], {
        popup,
      });
      // 数えるのは X の投稿画面が実際に開けたときだけ（map_share と同じ。押しただけ・失敗は数えない）
      if (shared) trackFunnel("review_share", "year_review");
    } catch {
      closePreparedSharePopup(popup);
    } finally {
      setSharing(false);
    }
  }, [review, sharing, slugMutation]);

  const years: number[] = [];
  for (let y = thisYear; y >= FIRST_YEAR; y--) years.push(y);

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 56 }}
      testID="year-review-screen"
    >
      <View style={{ width: "100%", maxWidth: 560, alignSelf: "center", gap: 20 }}>
        {/* 見出し: 年は大きく、「足あと」を橙で */}
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: color.textSecondary }}>ふり返り</Text>
          <Text style={{ fontSize: 30, fontWeight: "900", color: color.textPrimary }}>
            {year}年の<Text style={{ color: color.accentOrangeText }}>足あと</Text>
          </Text>
          {years.length > 1 ? (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              {years.map((y) => (
                <Pressable
                  key={y}
                  onPress={() => setYear(y)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: y === year }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: y === year ? color.accentPrimary : color.border,
                    backgroundColor: y === year ? color.surfaceEmphasis : color.surface,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: color.textPrimary }}>{y}年</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {query.isLoading ? (
          <ActivityIndicator color={color.accentPrimary} />
        ) : !review ? (
          <Text style={{ color: color.textMuted, fontSize: 14 }}>
            いまは読み込めませんでした。時間をおいて開き直してください。
          </Text>
        ) : review.total === 0 ? (
          <EmptyState year={year} />
        ) : (
          <ReviewContent review={review} sharing={sharing} onShare={onShare} />
        )}
      </View>
    </ScrollView>
  );
}

function EmptyState({ year }: { year: number }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: 15, lineHeight: 23, color: color.textSecondary }}>
        {year}年の足あとは、まだありません。今いる場所を記録すると、ここに一年分が積み上がっていきます。
      </Text>
      <Pressable
        onPress={() => navigate.toCheckinTab()}
        style={({ pressed }) => [ctaStyle, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
      >
        <MaterialIcons name="place" size={18} color={color.textOnAccent} />
        <Text style={ctaTextStyle}>現在地を記録する</Text>
      </Pressable>
    </View>
  );
}

function ReviewContent({
  review,
  sharing,
  onShare,
}: {
  review: YearReview;
  sharing: boolean;
  onShare: () => void;
}) {
  const maxMonth = Math.max(1, ...review.months);
  return (
    <>
      {/* 大きな数字3つ */}
      <View style={{ flexDirection: "row", gap: 8 }} testID="year-review-numbers">
        <BigNumber value={review.total} unit="回" label="足あと" />
        <BigNumber value={review.prefectures.length} unit="" label="都道府県" />
        <BigNumber value={review.municipalityCount} unit="" label="市区町村" />
      </View>
      <Text style={{ fontSize: 13, color: color.textMuted }}>
        {review.activeDays}日、足あとを残しました。
        {review.newMunicipalityCount > 0 ? `はじめて行った市区町村は${review.newMunicipalityCount}か所。` : ""}
      </Text>
      <Text style={{ fontSize: 12, color: color.textMuted }}>このふり返りは、これからもずっと無料です。</Text>

      {/* シェアと地図 */}
      <View style={{ gap: 10 }}>
        <Pressable
          onPress={onShare}
          disabled={sharing}
          style={({ pressed }) => [ctaStyle, (pressed || sharing) && { opacity: 0.8 }]}
          accessibilityRole="button"
          testID="year-review-share-x"
        >
          <MaterialIcons name="ios-share" size={18} color={color.textOnAccent} />
          <Text style={ctaTextStyle}>{sharing ? "準備中…" : "Xでシェアする"}</Text>
        </Pressable>
        <Pressable
          onPress={() => navigate.toMapTab()}
          style={({ pressed }) => [secondaryStyle, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
        >
          <MaterialIcons name="map" size={18} color={color.accentIndigo} />
          <Text style={{ fontSize: 15, fontWeight: "700", color: color.accentIndigo }}>地図で足あとをたどる</Text>
        </Pressable>
      </View>

      {/* 月ごと */}
      <Section title="月ごとの足あと">
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 96 }}>
          {review.months.map((n, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <Text style={{ fontSize: 10, color: color.textMuted }}>{n > 0 ? n : ""}</Text>
              <View
                style={{
                  width: "100%",
                  height: Math.max(n > 0 ? 4 : 1, Math.round((n / maxMonth) * 64)),
                  borderRadius: 2,
                  backgroundColor: n > 0 ? color.accentOrange : color.border,
                }}
              />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 4, marginTop: 4 }}>
          {MONTH_LABELS.map((m) => (
            <Text key={m} style={{ flex: 1, textAlign: "center", fontSize: 11, color: color.textMuted }}>
              {m}
            </Text>
          ))}
        </View>
      </Section>

      {/* 都道府県 */}
      <Section title="足あとを残した都道府県">
        {review.prefectures.map((p) => (
          <Row key={p.name} left={p.name} right={`${p.count}回`} />
        ))}
      </Section>

      {/* はじめての市区町村 */}
      {review.newMunicipalities.length > 0 ? (
        <Section title="はじめて足あとを残した市区町村">
          {review.newMunicipalities.map((m) => (
            <Row
              key={`${m.prefecture}-${m.municipality}`}
              left={`${m.prefecture} ${m.municipality}`}
              right={formatMonthDay(m.firstAt)}
            />
          ))}
          {review.newMunicipalityCount > review.newMunicipalities.length ? (
            <Text style={{ fontSize: 12, color: color.textMuted, marginTop: 6 }}>
              ほか{review.newMunicipalityCount - review.newMunicipalities.length}か所
            </Text>
          ) : null}
        </Section>
      ) : null}
    </>
  );
}

function formatMonthDay(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

function BigNumber({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        paddingVertical: 14,
        paddingHorizontal: 8,
        borderRadius: 8,
        backgroundColor: color.surfaceEmphasis,
        alignItems: "center",
        gap: 2,
      }}
    >
      <Text style={{ fontSize: 28, fontWeight: "900", color: color.textPrimary }} numberOfLines={1} adjustsFontSizeToFit>
        {value.toLocaleString("ja-JP")}
        {unit ? <Text style={{ fontSize: 14, fontWeight: "700" }}>{unit}</Text> : null}
      </Text>
      <Text style={{ fontSize: 12, fontWeight: "700", color: color.textSecondary }}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: "800", color: color.textPrimary }}>{title}</Text>
      <View>{children}</View>
    </View>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: color.border,
        gap: 12,
      }}
    >
      <Text style={{ flex: 1, fontSize: 14, color: color.textPrimary }} numberOfLines={2}>
        {left}
      </Text>
      <Text style={{ fontSize: 13, color: color.textMuted }}>{right}</Text>
    </View>
  );
}

const ctaStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  gap: 8,
  minHeight: 48,
  paddingHorizontal: 20,
  borderRadius: 8,
  backgroundColor: color.accentPrimary,
};

const ctaTextStyle = { fontSize: 15, fontWeight: "800" as const, color: color.textOnAccent };

const secondaryStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  gap: 8,
  minHeight: 48,
  paddingHorizontal: 20,
  borderRadius: 8,
  borderWidth: 1,
  borderColor: color.border,
  backgroundColor: color.surface,
};
