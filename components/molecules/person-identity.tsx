/**
 * 人の表示の正本: アイコン・アカウント名・@ID・フォロワー数をセットで出し、
 * 押すとその人の X アカウントが開く（2026-12-23 りんくさんの決まり
 * 「人を出すところは全部この4つをセットで」「押すとその人のアカウントに直接飛べる」）。
 *
 * - @ID が分からない人は押せない表示にし、「X アカウント不明」と言葉で示す（黙って欠けると不具合に見える）。
 * - フォロワー数が無い人は数字を作らず「フォロワー数 不明」と出す（0 と見せない）。
 * - ★これを別の Pressable の中に入れない（Web で button の入れ子になり hydration エラーになる）。
 *   カード全体を押せるようにしたいときは、これと並べて別の Pressable を置く。
 */
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { FollowersChip } from "@/components/molecules/followers-chip";
import { normalizeTwitterUsername } from "@/lib/twitter-username";
import { xProfileHref } from "@/lib/x/person-link";
import { openTwitterProfile } from "@/lib/navigation/external-links";
import { color } from "@/theme/tokens";

export type PersonIdentityProps = {
  displayName: string;
  handle: string | null | undefined;
  profileImage: string | null | undefined;
  followersCount: number | null | undefined;
  recyclingKey?: string;
  avatarSize?: number;
  /** row: 左にアイコン・右に文字（一覧）。center: 縦に中央寄せ（封筒・プロフィール） */
  layout?: "row" | "center";
  /** アイコンを囲む枠など、アイコンの見た目だけ変えたいとき */
  avatarFrameStyle?: StyleProp<ViewStyle>;
  /** 名前の行の右に足すもの（「未開封」など） */
  nameAccessory?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** X のプロフィール URL は lib/x/person-link.ts の xProfileHref だけで組む（#272 の見張り） */
export function xProfileUrl(handle: string | null | undefined): string | null {
  return xProfileHref(normalizeTwitterUsername(handle));
}

export function PersonIdentity({
  displayName,
  handle: rawHandle,
  profileImage,
  followersCount,
  recyclingKey,
  avatarSize = 44,
  layout = "row",
  avatarFrameStyle,
  nameAccessory,
  style,
}: PersonIdentityProps) {
  const handle = normalizeTwitterUsername(rawHandle);
  const url = xProfileUrl(handle);
  const followers =
    typeof followersCount === "number" && followersCount > 0 ? followersCount : null;
  const centered = layout === "center";

  const avatar = (
    <CreatorAvatar
      src={profileImage}
      alt={displayName}
      fallbackInitial={displayName.slice(0, 1) || "?"}
      size={avatarSize}
      twitterHandle={handle}
      recyclingKey={recyclingKey}
    />
  );

  const body = (
    <>
      {avatarFrameStyle ? <View style={avatarFrameStyle}>{avatar}</View> : avatar}
      <View style={[styles.text, centered && styles.textCentered]}>
        <View style={[styles.nameRow, centered && styles.nameRowCentered]}>
          <Text
            style={[styles.name, centered && styles.nameLarge]}
            numberOfLines={centered ? 2 : 1}
          >
            {displayName}
          </Text>
          {nameAccessory}
        </View>
        <View style={[styles.metaRow, centered && styles.metaRowCentered]}>
          {handle ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{handle}
            </Text>
          ) : (
            <Text style={styles.missing} numberOfLines={1}>
              X アカウント不明
            </Text>
          )}
          {followers !== null ? (
            <FollowersChip count={followers} compact />
          ) : handle ? (
            <Text style={styles.missing} numberOfLines={1}>
              フォロワー数 不明
            </Text>
          ) : null}
        </View>
      </View>
    </>
  );

  const containerStyle = [styles.base, centered ? styles.center : styles.row, style];

  if (!url) {
    return <View style={containerStyle}>{body}</View>;
  }

  return (
    <Pressable
      onPress={() => void openTwitterProfile(handle ?? "")}
      accessibilityRole="link"
      accessibilityLabel={`${displayName}（@${handle}）の X アカウントを開く`}
      hitSlop={4}
      style={({ pressed }) => [...containerStyle, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: 0,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexShrink: 1,
  },
  center: {
    alignItems: "center",
    gap: 8,
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    flexShrink: 1,
    minWidth: 0,
    gap: 3,
  },
  textCentered: {
    alignItems: "center",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  nameRowCentered: {
    justifyContent: "center",
  },
  name: {
    color: color.textPrimary,
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  nameLarge: {
    fontSize: 20,
    textAlign: "center",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  metaRowCentered: {
    justifyContent: "center",
  },
  handle: {
    color: color.textMuted,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  missing: {
    color: color.textMuted,
    fontSize: 12,
  },
});
