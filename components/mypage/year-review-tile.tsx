/**
 * マイページの「ふり返り」タイル。年間ふり返り（app/review.tsx）への常設の入口。
 *
 * 「ぱっと見て分からない機能は無いのと同じ」（りんくさん 2026-12-02）なので、
 * 設定リストの奥ではなくプロフィールのすぐ下に置き、今年の数字をそのまま見せる。
 * 課金の文言は入れない（iOS でも出すため。PR #123）。
 *
 * ★tRPC を呼ぶので、マイページの認証済み画面（tRPC Provider の内側）でだけ使う。
 */
import React from "react";
import { Pressable, Text, View } from "react-native";
import { trpc } from "@/lib/trpc";
import { navigate } from "@/lib/navigation/app-routes";
import { color } from "@/theme/tokens";
import MaterialIcons from "@/lib/icons/material-icons";
import { jstYear } from "@/modules/encounter/core/year-review";

type YearReviewTileProps = {
  /** ふり返る年。省略時は今年（日本時間）。1月前半の年末入口では前の年を渡す */
  year?: number;
  /** ファネルの入口（modules/encounter/core/funnel.ts の FUNNEL_ENTRIES） */
  entry?: "mypage_tile" | "season_mypage";
};

export function YearReviewTile({ year: yearProp, entry = "mypage_tile" }: YearReviewTileProps = {}) {
  const year = yearProp ?? jstYear();
  const query = trpc.zukan.yearReview.useQuery({ year }, { retry: false, refetchOnWindowFocus: false });
  const review = query.data?.review ?? null;

  const summary = !review
    ? `${year}年の足あとをまとめて見る`
    : review.total === 0
      ? "記録すると、ここに一年分が積み上がります"
      : `${review.total}回・${review.prefectures.length}都道府県・${review.municipalityCount}市区町村`;

  return (
    <Pressable
      onPress={() => navigate.toReview(entry, yearProp)}
      accessibilityRole="button"
      accessibilityLabel={`${year}年の足あと。${summary}`}
      testID="mypage-year-review-tile"
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 14,
          paddingHorizontal: 16,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: color.border,
          backgroundColor: color.surfaceEmphasis,
        },
        pressed && { opacity: 0.8 },
      ]}
    >
      <MaterialIcons name="auto-graph" size={26} color={color.accentOrange} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>
          {year}年の<Text style={{ color: color.accentOrangeText }}>足あと</Text>
        </Text>
        <Text style={{ marginTop: 2, fontSize: 13, color: color.textSecondary }} numberOfLines={2}>
          {summary}
        </Text>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={color.textMuted} />
    </Pressable>
  );
}
