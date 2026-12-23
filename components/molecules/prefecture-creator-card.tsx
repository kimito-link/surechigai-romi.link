import MaterialIcons from "@/lib/icons/material-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatRelativeJa } from "@/lib/date-utils";
import type { PrefectureCreatorListRow } from "@/modules/encounter/core/prefecture-creator-types";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { CategoryChips } from "@/components/molecules/category-chips";
import { palette } from "@/theme/tokens";
import { personCard } from "@/lib/x/person-link";
import { openPersonCard } from "@/lib/x/open-person-card";

export type PrefectureCreator = PrefectureCreatorListRow;

type PrefectureCreatorCardProps = {
  creator: PrefectureCreator;
  onPress?: (shareSlug: string) => void;
  /** 閲覧者の属性。一致したものだけチップを強調する（数字は出さない） */
  viewerCategories?: readonly string[];
  /** 最終滞在の行を差し替える（さがす画面の検索結果では「渋谷区・3時間前」のように場所を出す） */
  stayedText?: string;
  /** kimito.link の公開ページの有無（useKimitoPages の答え。undefined＝まだ分からない） */
  hasKimitoPage?: boolean;
};

/**
 * surechigai-nico の CreatorRow 相当。
 * アバター + 表示名 + @handle + フォロワー数 + 最終滞在。
 * タップ: kimito.link の公開ページがあればそこ、無い・分からなければアプリの中の /u/<shareSlug>
 * （人の表示ルール 2026-12-23 20:07 JST。X へは直接飛ばない）。
 */
export function PrefectureCreatorCard({
  creator,
  onPress,
  viewerCategories,
  stayedText,
  hasKimitoPage,
}: PrefectureCreatorCardProps) {
  const fallbackInitial = (creator.displayName || creator.twitterHandle || "?").slice(0, 1);
  const card = personCard({
    iconUrl: creator.profileImage,
    name: creator.displayName,
    username: creator.twitterHandle,
    followers: creator.followersCount,
    hasKimitoPage,
    inAppProfileHref: creator.shareSlug && onPress ? `/u/${creator.shareSlug}` : null,
  });
  const canOpen = card.pressable;
  const handlePress = () => {
    if (card.target === "in-app" && creator.shareSlug && onPress) onPress(creator.shareSlug);
    else openPersonCard(card);
  };

  const content = (
    <>
      <CreatorAvatar
        src={creator.profileImage}
        alt={creator.displayName}
        fallbackInitial={fallbackInitial}
        recyclingKey={`creator-${creator.userId}-${creator.twitterHandle ?? "x"}`}
        twitterHandle={creator.twitterHandle}
        style={styles.avatar}
      />

      <View style={styles.info}>
        <Text style={styles.displayName} numberOfLines={1}>
          {creator.displayName}
        </Text>
        {card.handleLabel ? (
          <Text style={styles.handle} numberOfLines={1}>
            {card.handleLabel}
          </Text>
        ) : null}
        <Text style={styles.followers} numberOfLines={1}>
          {card.followersLabel}
        </Text>
        <Text style={styles.stayedMeta}>
          {stayedText ?? `この県に最後に滞在: ${formatRelativeJa(creator.lastStayedAt)}`}
        </Text>
        {creator.categories.length > 0 ? (
          <View style={styles.categoryRow}>
            <CategoryChips ids={creator.categories} highlight={viewerCategories} />
          </View>
        ) : null}
      </View>

      {creator.isLive ? (
        <View style={styles.liveBadge} accessibilityLabel="LIVE">
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
      ) : canOpen ? (
        <MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
      ) : null}
    </>
  );

  if (!canOpen) {
    return (
      <View style={[styles.card, creator.isLive && styles.cardLive]}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        creator.isLive && styles.cardLive,
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="link"
      accessibilityLabel={card.target === "kimito" ? card.ariaLabel ?? undefined : `${creator.displayName}の軌跡を見る`}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(0,0,0,0.08)",
  },
  cardLive: {
    borderColor: "#FCA5A5",
    backgroundColor: "#FFFBFB",
  },
  cardPressed: {
    borderColor: palette.kimitoBlue,
    opacity: 0.92,
  },
  avatar: {
    flexShrink: 0,
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  displayName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1A202C",
    lineHeight: 20,
  },
  handle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1D9BF0",
  },
  followers: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4A5568",
  },
  stayedMeta: {
    fontSize: 11,
    color: "#8A7960",
    marginTop: 2,
    lineHeight: 16,
  },
  categoryRow: {
    marginTop: 4,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
  },
  liveText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#DC2626",
  },
});
