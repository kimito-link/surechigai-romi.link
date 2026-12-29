import MaterialIcons from "@/lib/icons/material-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatRelativeJa } from "@/lib/date-utils";
import type { PrefectureCreatorListRow } from "@/modules/encounter/core/prefecture-creator-types";
import { PersonIdentity } from "@/components/molecules/person-identity";
import { CategoryChips } from "@/components/molecules/category-chips";
import { color, palette } from "@/theme/tokens";

export type PrefectureCreator = PrefectureCreatorListRow;

type PrefectureCreatorCardProps = {
  creator: PrefectureCreator;
  onPress?: (shareSlug: string) => void;
  /** アイコン・名前・@ID を押したとき（行き先へ進む前に呼ぶ） */
  onPersonPress?: () => void;
  /** 閲覧者の属性。一致したものだけチップを強調する（数字は出さない） */
  viewerCategories?: readonly string[];
  /** 最終滞在の行を差し替える（さがす画面の検索結果では「渋谷区・3時間前」のように場所を出す） */
  stayedText?: string;
};

/**
 * surechigai-nico の CreatorRow 相当。
 * 人の部分（アイコン・名前・@ID・フォロワー数）は PersonIdentity で、押すとその人の足あとのページ（そこから kimito.link）。
 * その下の「最終滞在・軌跡を見る」の行を押すと /u/<shareSlug> へ。
 * ★カード全体を1つの Pressable にしない（Web で button の入れ子になる）。
 */
export function PrefectureCreatorCard({
  creator,
  onPress,
  onPersonPress,
  viewerCategories,
  stayedText,
}: PrefectureCreatorCardProps) {
  const canOpen = Boolean(creator.shareSlug && onPress);

  const trailRow = (
    <>
      <Text style={styles.stayedMeta} numberOfLines={2}>
        {stayedText ?? `この県に最後に滞在: ${formatRelativeJa(creator.lastStayedAt)}`}
      </Text>
      {creator.isLive ? (
        <View style={styles.liveBadge} accessibilityLabel="LIVE">
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
      ) : null}
      {canOpen ? (
        <View style={styles.trailLink}>
          <Text style={styles.trailLinkText}>足あとを見る</Text>
          <MaterialIcons name="chevron-right" size={18} color={palette.kimitoBlue} />
        </View>
      ) : null}
    </>
  );

  return (
    <View style={[styles.card, creator.isLive && styles.cardLive]}>
      <PersonIdentity
        displayName={creator.displayName}
        handle={creator.twitterHandle}
        profileImage={creator.profileImage}
        followersCount={creator.followersCount}
        kimitoProfileUrl={creator.kimitoProfileUrl}
        shareSlug={creator.shareSlug}
        onOpen={onPersonPress}
        recyclingKey={`creator-${creator.userId}-${creator.twitterHandle ?? "x"}`}
        avatarSize={48}
      />
      {creator.categories.length > 0 ? (
        <View style={styles.categoryRow}>
          <CategoryChips ids={creator.categories} highlight={viewerCategories} />
        </View>
      ) : null}
      {canOpen ? (
        <Pressable
          onPress={() => onPress!(creator.shareSlug!)}
          style={({ pressed }) => [styles.trailRow, pressed && styles.trailRowPressed]}
          accessibilityRole="link"
          accessibilityLabel={`${creator.displayName}の足あとを見る`}
        >
          {trailRow}
        </Pressable>
      ) : (
        <View style={styles.trailRow}>{trailRow}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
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
  stayedMeta: {
    flex: 1,
    fontSize: 12,
    color: color.textMuted,
    lineHeight: 16,
  },
  categoryRow: {
    marginTop: 0,
  },
  trailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#0000000F",
  },
  trailRowPressed: {
    opacity: 0.7,
  },
  trailLink: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  trailLinkText: {
    color: palette.kimitoBlue,
    fontSize: 12,
    fontWeight: "800",
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: palette.red600,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.white,
  },
  liveText: {
    fontSize: 12,
    fontWeight: "800",
    color: palette.white,
  },
});
