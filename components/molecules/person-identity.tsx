/**
 * 人の表示の正本: アイコン・アカウント名・@ID・フォロワー数をセットで出す。
 * 押すと、その人の kimito.link プロフィール。公開ページが無い人はアプリの中のプロフィール（/u/<slug>）。
 * ★いきなり X へは飛ばさない（X へは kimito.link のページ・アプリ内プロフィールから）。
 *   2026-12-23 11:07 りんくさんの決まり（kimito.link シリーズ共通）。行き先は lib/x/person-link.ts の personTarget。
 *
 * - フォロワー数が取れていない人は数字を作らず「フォロワー未取得」。
 * - @ID が分からない人は「X アカウント不明」。X をつないでいないと確かめられた人（xLinked === false）は「X 未連携」。
 * - ゲスト・退会した人（unavailable）は押せない形にし、@ID・画像を出さない。
 * - ★これを別の Pressable の中に入れない（Web で button の入れ子になり hydration エラーになる）。
 *   カード全体を押せるようにしたいときは、これと並べて別の Pressable を置く。
 */
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { FollowersChip } from "@/components/molecules/followers-chip";
import { normalizeTwitterUsername } from "@/lib/twitter-username";
import { personTarget } from "@/lib/x/person-link";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { navigate } from "@/lib/navigation";
import { color } from "@/theme/tokens";

export type PersonIdentityProps = {
  displayName: string;
  handle: string | null | undefined;
  profileImage: string | null | undefined;
  followersCount: number | null | undefined;
  /** false: X をつないでいないと確かめられた人（Apple・Google だけ）。「X 未連携」と出す */
  xLinked?: boolean | null;
  /** サーバーが確かめた kimito.link 公開プロフィール（あれば押すとここ） */
  kimitoProfileUrl?: string | null;
  /** アプリ内プロフィール /u/<slug>（kimito.link のページが無い人の行き先） */
  shareSlug?: string | null;
  /** ゲスト・退会した人。押せない・@ID と画像を出さない */
  unavailable?: boolean;
  recyclingKey?: string;
  avatarSize?: number;
  /** row: 左にアイコン・右に文字（一覧）。center: 縦に中央寄せ（封筒・プロフィール） */
  layout?: "row" | "center";
  /** アイコンを囲む枠など、アイコンの見た目だけ変えたいとき */
  avatarFrameStyle?: StyleProp<ViewStyle>;
  /** 名前の行の右に足すもの（「未開封」など） */
  nameAccessory?: React.ReactNode;
  /** 押したときに、行き先へ進む前に呼ぶ（さがす画面で「最近見た人」に覚えるなど） */
  onOpen?: () => void;
  /** true: アイコンが無い相手に小さく「アイコン未設定」を出す（すれ違い一覧用） */
  showMissingAvatarLabel?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function PersonIdentity({
  displayName,
  handle: rawHandle,
  profileImage,
  followersCount,
  xLinked,
  kimitoProfileUrl,
  shareSlug,
  unavailable = false,
  recyclingKey,
  avatarSize = 44,
  layout = "row",
  avatarFrameStyle,
  nameAccessory,
  onOpen,
  showMissingAvatarLabel = false,
  style,
}: PersonIdentityProps) {
  const handle = unavailable ? null : normalizeTwitterUsername(rawHandle);
  const target = personTarget({ kimitoProfileUrl, shareSlug, handle, unavailable });
  const followers =
    typeof followersCount === "number" && followersCount > 0 ? followersCount : null;
  const centered = layout === "center";
  const hasAvatar = Boolean(handle || profileImage);

  const avatar = (
    <CreatorAvatar
      src={unavailable ? null : profileImage}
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
        {unavailable ? null : (
          <View style={[styles.metaRow, centered && styles.metaRowCentered]}>
            {handle ? (
              <Text style={styles.handle} numberOfLines={1}>
                @{handle}
              </Text>
            ) : (
              <Text style={styles.missing} numberOfLines={1}>
                {xLinked === false ? "X 未連携" : "X アカウント不明"}
              </Text>
            )}
            {followers !== null ? (
              <FollowersChip count={followers} compact />
            ) : (
              <Text style={styles.missing} numberOfLines={1}>
                フォロワー未取得
              </Text>
            )}
            {showMissingAvatarLabel && !hasAvatar ? (
              <Text style={styles.missing} numberOfLines={1}>
                アイコン未設定
              </Text>
            ) : null}
          </View>
        )}
      </View>
    </>
  );

  const containerStyle = [styles.base, centered ? styles.center : styles.row, style];

  if (target.kind === "none") {
    return <View style={containerStyle}>{body}</View>;
  }

  const onPress = () => {
    onOpen?.();
    if (target.kind === "kimito") void openExternalUrl(target.href);
    else navigate.toPublicTrail(target.slug);
  };
  const label =
    target.kind === "kimito"
      ? `${displayName}の kimito.link プロフィールを開く`
      : `${displayName}のプロフィールを開く`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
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
