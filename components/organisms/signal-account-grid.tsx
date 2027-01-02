import MaterialIcons from "@/lib/icons/material-icons";
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { palette } from "@/theme/tokens";
import { formatEncounterDate } from "@/lib/post/encounter-shared";
import { PersonIdentity } from "@/components/molecules/person-identity";
import { formatFollowersCount } from "@/lib/kimito-person-core";
import { toPublicPlaceLabel } from "@/lib/public-place-label";

export type SignalAccountItem = {
  id: number;
  partnerId?: number;
  partnerName: string | null;
  partnerUsername?: string | null;
  partnerDisplayName?: string | null;
  partnerProfileImage?: string | null;
  partnerFollowersCount?: number | null;
  partnerXLinked?: boolean | null;
  partnerShareSlug?: string | null;
  partnerKimitoUrl?: string | null;
  partnerTotalEncounters: number;
  tier: number;
  areaName: string | null;
  prefecture: string | null;
  occurredAt?: Date | string;
  openedByMe: Date | string | null;
};

type SignalAccountGridProps = {
  items: SignalAccountItem[];
  isDesktop?: boolean;
  isFetching?: boolean;
  onPressItem: (item: SignalAccountItem) => void;
  style?: StyleProp<ViewStyle>;
  /** overlay=地図上に重ねる / docked=地図の下に置く（モバイル向け） */
  layout?: "overlay" | "docked";
};

const TIER_GRADE: Record<number, { label: string; color: string }> = {
  5: { label: "A", color: "#F59E0B" },
  4: { label: "B", color: "#3B82F6" },
  3: { label: "C", color: "#00B894" },
  2: { label: "D", color: "#94A3B8" },
  1: { label: "D", color: "#94A3B8" },
};

/**
 * 人の札に並ぶ回数。書き方はフォロワー数と同じ（1万以上「1.2万」・小数1桁切り捨て、12-27 りんく「そろえたほうがいい」）。
 * 以前は四捨五入（1.25万→1.3万）・10万以上は小数なしで、隣のフォロワー数とずれていた。
 */
function formatCount(count?: number | null): string {
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return "-";
  return formatFollowersCount(count);
}

function labelFor(item: SignalAccountItem): string {
  const fromArea = toPublicPlaceLabel(item.areaName);
  if (fromArea) return fromArea;
  const fromPrefecture = toPublicPlaceLabel(item.prefecture);
  if (fromPrefecture) return fromPrefecture;
  return "すれ違い";
}

function displayNameFor(item: SignalAccountItem): string {
  return item.partnerDisplayName || item.partnerName || item.partnerUsername || "ロミユーザー";
}

function AccountCard({
  item,
  isDesktop,
  onPress,
}: {
  item: SignalAccountItem;
  isDesktop: boolean;
  onPress: () => void;
}) {
  const grade = TIER_GRADE[item.tier] ?? TIER_GRADE[1];
  const unread = !item.openedByMe;

  // ★カード全体を1つの Pressable にしない。人の部分（押すと X）と封筒を開く部分を並べる
  //   （入れ子にすると Web で button の入れ子になり hydration エラー）。
  return (
    <View
      style={[
        styles.card,
        { width: isDesktop ? "49%" : "100%" },
        unread && styles.cardUnread,
      ]}
    >
      <PersonIdentity
        displayName={displayNameFor(item)}
        handle={item.partnerUsername}
        profileImage={item.partnerProfileImage}
        followersCount={item.partnerFollowersCount}
        xLinked={item.partnerXLinked}
        kimitoProfileUrl={item.partnerKimitoUrl}
        shareSlug={item.partnerShareSlug}
        avatarSize={42}
        recyclingKey={String(item.partnerId ?? item.id)}
        showMissingAvatarLabel
        nameAccessory={unread ? <Text style={styles.unreadLabel}>未開封</Text> : null}
      />

      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${displayNameFor(item)}とのすれ違いを${unread ? "開く" : "見る"}、${labelFor(item)}`}
        style={({ pressed }) => [styles.openRow, pressed && { opacity: 0.78 }]}
      >
        {/* どこで・いつすれ違ったかを先に見せる(docs/investigation/dashboard-redesign-2026-07-14.md Step6) */}
        <Text style={styles.accountPlace} numberOfLines={1}>
          {labelFor(item)}
          {item.occurredAt ? ` · ${formatEncounterDate(item.occurredAt)}` : ""}
          {`  ·  すれ違い ${formatCount(item.partnerTotalEncounters)}回`}
        </Text>
        <View style={styles.openRight}>
          <View
            style={[styles.gradeBadge, { borderColor: grade.color }]}
            accessibilityLabel={`等級 ${grade.label}`}
          >
            <Text style={styles.gradeText}>{grade.label}</Text>
          </View>
          <Text style={styles.openLabel}>{unread ? "開く" : "見る"}</Text>
          <MaterialIcons name="chevron-right" size={18} color="#64748B" />
        </View>
      </Pressable>
    </View>
  );
}

export function SignalAccountGrid({
  items,
  isDesktop = false,
  isFetching = false,
  onPressItem,
  style,
  layout = "overlay",
}: SignalAccountGridProps) {
  const visibleItems = items.slice(0, isDesktop ? 10 : 5);
  const unreadCount = items.filter((item) => !item.openedByMe).length;
  const isDocked = layout === "docked";

  return (
    <View style={[styles.panel, isDocked && styles.panelDocked, style]}>
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.plusBadge}>
            <MaterialIcons name="add" size={18} color="#047857" />
          </View>
          <Text style={styles.title}>
            届いたすれ違い{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </Text>
        </View>
        <Text style={styles.headerHint}>{isFetching ? "更新中" : "すれちがい順"}</Text>
      </View>

      {visibleItems.length > 0 ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={isDocked ? styles.dockedScroll : undefined}
          contentContainerStyle={styles.listContent}
        >
          <View style={styles.grid}>
            {visibleItems.map((item) => (
              <AccountCard
                key={item.id}
                item={item}
                isDesktop={isDesktop}
                onPress={() => onPressItem(item)}
              />
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>開封済みの履歴も、まだありません</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.95)",
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 8,
    overflow: "hidden",
  },
  panelDocked: {
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  dockedScroll: {
    maxHeight: 320,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  plusBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#A7F3D0",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: "#0F172A",
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 0,
  },
  headerHint: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  card: {
    minHeight: 64,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  openRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 32,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  openRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  openLabel: {
    color: "#00427B",
    fontSize: 12,
    fontWeight: "800",
  },
  cardUnread: {
    borderColor: "#BFDBFE",
    backgroundColor: "#F8FBFF",
  },
  unreadLabel: {
    color: "#00427B",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
  },
  accountPlace: {
    color: "#334155",
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  gradeBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 4,
    borderRadius: 6,
    borderWidth: 1.5,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  gradeText: {
    color: "#0F172A",
    fontSize: 12,
    fontWeight: "900",
  },
  empty: {
    alignItems: "flex-start",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  emptyText: {
    color: "#334155",
    fontSize: 14,
    lineHeight: 21,
  },
});
