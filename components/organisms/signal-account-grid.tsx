import MaterialIcons from "@/lib/icons/material-icons";
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { palette } from "@/theme/tokens";
import { formatEncounterDate } from "@/lib/post/encounter-shared";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { toPublicPlaceLabel } from "@/lib/public-place-label";
import { personCard } from "@/lib/x/person-link";

export type SignalAccountItem = {
  id: number;
  partnerId?: number;
  partnerName: string | null;
  partnerUsername?: string | null;
  partnerDisplayName?: string | null;
  partnerProfileImage?: string | null;
  partnerFollowersCount?: number | null;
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

// @handle は personCard（lib/x/person-link.ts の normalizeXUsername）で検証する。
// ★partnerName（表示名）へフォールバックしない（2026-08-07: 「@君斗りんく@動員ちゃれんじ」のような不正な表示になる）。
// 取れないときは @ID を出さない（以前は「ID 123」を出していた。内部 ID を他人に見せる意味はない）。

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
  // ★人の表示（2026-12-23 20:07 JST）: @ID とフォロワー数は personCard の形で出す。
  //   フォロワー数が無いときは「フォロワー未取得」（すれ違い回数で埋めない＝取れていない数字を作らない）。
  //   このカードを押すと封筒（相手のアプリの中のプロフィール）が開く。kimito.link へはそこから。
  const person = personCard({
    iconUrl: item.partnerProfileImage,
    name: displayNameFor(item),
    username: item.partnerUsername,
    followers: item.partnerFollowersCount,
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${displayNameFor(item)}、${labelFor(item)}${item.openedByMe ? "" : "、未開封"}`}
      style={({ pressed }) => [
        styles.card,
        { width: isDesktop ? "49%" : "100%" },
        !item.openedByMe && styles.cardUnread,
        pressed && { opacity: 0.78, transform: [{ scale: 0.995 }] },
      ]}
    >
      {/* CreatorAvatar は kimito OGP 除外 → X CDN 実画像 → unavatar → イニシャル の順で
          解決する（zukan と同じ部品）。twitterHandle を必ず渡すこと。渡さないと
          unavatar フォールバックが効かずイニシャル表示に落ちる。 */}
      <CreatorAvatar
        src={item.partnerProfileImage}
        alt={displayNameFor(item)}
        fallbackInitial={displayNameFor(item).slice(0, 1)}
        size={44}
        twitterHandle={item.partnerUsername}
        recyclingKey={String(item.partnerId ?? item.id)}
        style={styles.avatar}
      />

      <View style={styles.accountMain}>
        <View style={styles.nameRow}>
          <Text style={styles.accountName} numberOfLines={1}>
            {displayNameFor(item)}
          </Text>
          {!item.openedByMe ? <Text style={styles.unreadLabel}>未開封</Text> : null}
        </View>
        {/* どこで・いつすれ違ったかを先に見せる(docs/investigation/dashboard-redesign-2026-07-14.md Step6) */}
        <View style={styles.metaRow}>
          <Text style={styles.accountPlace} numberOfLines={1}>
            {labelFor(item)}
            {item.occurredAt ? ` · ${formatEncounterDate(item.occurredAt)}` : ""}
          </Text>
        </View>
        <View style={styles.subMetaRow}>
          {person.handleLabel ? (
            <Text style={styles.accountHandle} numberOfLines={1}>
              {person.handleLabel}
            </Text>
          ) : null}
          <Text style={styles.accountCount} numberOfLines={1}>
            {person.followersLabel}
          </Text>
        </View>
      </View>

      <View style={styles.rightMeta}>
        <View
          style={[styles.gradeBadge, { borderColor: grade.color }]}
          accessibilityLabel={`等級 ${grade.label}`}
        >
          <Text style={styles.gradeText}>{grade.label}</Text>
        </View>
      </View>
    </Pressable>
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
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: palette.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardUnread: {
    borderColor: "#BFDBFE",
    backgroundColor: "#F8FBFF",
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#E2E8F0",
  },
  accountMain: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  accountName: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20,
    flexShrink: 1,
  },
  unreadLabel: {
    color: "#00427B",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  accountPlace: {
    color: "#334155",
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  subMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  accountHandle: {
    color: "#475569",
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  accountCount: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  rightMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginLeft: 8,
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
