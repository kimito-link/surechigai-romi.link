import MaterialIcons from "@/lib/icons/material-icons";
import { Image } from "expo-image";
import { normalizeTwitterAvatarUrl } from "@/lib/profile-image";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import type * as Auth from "@/lib/_core/auth";
import { color, palette } from "@/theme/tokens";
import { FollowersChip } from "@/components/molecules/followers-chip";

type UserAccountChipProps = {
  user: Auth.User;
  compact?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
};

function validFollowers(count?: number | null): number | null {
  return typeof count === "number" && Number.isFinite(count) && count >= 0 ? count : null;
}

export function UserAccountChip({ user, compact = false, onPress, style }: UserAccountChipProps) {
  const displayName = user.name || user.username || "ロミユーザー";
  // ★内部 ID（"clerk:user_…"）は出さない。Apple でログインした人は X の @ が無く、
  //   内部 ID がそのまま出て iPad で右にはみ出していた（2026-11-21 build 556 Guideline 4 の却下画面）。
  const accountId = user.username ? `@${user.username}` : user.twitterId ? user.twitterId : null;
  // X の @ID が無い人は未連携扱い（Apple / kimito.link だけ等）。数は作らず文言で出す（#308/#310 と同じ）
  const xLinked = Boolean(user.username || user.twitterId);
  const followersCount = validFollowers(user.followersCount);
  const baseStyle: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: compact ? 60 : 66,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.kimitoBlue + "33",
    borderRadius: 12,
    paddingHorizontal: compact ? 10 : 12,
    paddingVertical: compact ? 8 : 10,
    gap: compact ? 9 : 11,
  };

  const content = (
    <>
      <View style={[styles.avatarRing, { width: compact ? 42 : 48, height: compact ? 42 : 48, borderRadius: compact ? 21 : 24 }]}>
        {user.profileImage ? (
          <Image
            source={{ uri: normalizeTwitterAvatarUrl(user.profileImage) ?? user.profileImage }}
            style={{
              width: compact ? 36 : 42,
              height: compact ? 36 : 42,
              borderRadius: compact ? 18 : 21,
              backgroundColor: color.surfaceAlt,
            }}
            contentFit="cover"
          />
        ) : (
          <View
            style={{
              width: compact ? 36 : 42,
              height: compact ? 36 : 42,
              borderRadius: compact ? 18 : 21,
              backgroundColor: color.surfaceAlt,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="person" size={compact ? 20 : 23} color={color.textMuted} />
          </View>
        )}
        <View style={styles.onlineDot} />
      </View>

      <View style={styles.accountMain}>
        <View style={styles.statusRow}>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={[styles.statusText, { fontSize: compact ? 10 : 11 }]} numberOfLines={1}>
              ログイン中
            </Text>
          </View>
          <Text
            style={[styles.accountName, { fontSize: compact ? 14 : 15 }]}
            numberOfLines={2}
          >
            {displayName}
          </Text>
        </View>

        <View style={styles.metaRow}>
          {accountId ? (
            <View style={styles.metaPill}>
              <MaterialIcons name="alternate-email" size={compact ? 12 : 13} color={palette.kimitoInkMuted} />
              <Text style={[styles.metaLabel, { fontSize: compact ? 10 : 11 }]} numberOfLines={1}>
                アカウントID
              </Text>
              <Text
                style={[styles.metaValue, styles.metaValueShrink, { fontSize: compact ? 11 : 12 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {accountId}
              </Text>
            </View>
          ) : null}

          {/* 数があるときは kimito.link の公開ページと同じ札。無いときは「—」を出さず、
              X 未連携 / フォロワー未取得（#308/#310 と同じ決まり）。 */}
          {!xLinked ? (
            <View style={styles.metaPill}>
              <Text
                style={[styles.metaValue, styles.followersValue, { fontSize: compact ? 11 : 12 }]}
                numberOfLines={1}
              >
                X 未連携
              </Text>
            </View>
          ) : null}
          {typeof followersCount === "number" ? (
            <FollowersChip count={followersCount} compact />
          ) : (
            <View style={styles.metaPill}>
              <MaterialIcons name="groups" size={compact ? 12 : 13} color={palette.kimitoBlue} />
              <Text
                style={[styles.metaValue, styles.followersValue, { fontSize: compact ? 11 : 12 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                フォロワー未取得
              </Text>
            </View>
          )}
        </View>
      </View>

      {onPress ? (
        <MaterialIcons name="expand-more" size={18} color={color.textMuted} />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [baseStyle, pressed ? { opacity: 0.72, transform: [{ scale: 0.99 }] } : null, style]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{content}</View>;
}

const styles = StyleSheet.create({
  avatarRing: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.kimitoBlueSoft,
    borderWidth: 1,
    borderColor: palette.kimitoBlue + "33",
  },
  onlineDot: {
    position: "absolute",
    right: 1,
    bottom: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: color.success,
    borderWidth: 2,
    borderColor: palette.white,
  },
  accountMain: {
    minWidth: 0,
    flex: 1,
    gap: 5,
  },
  statusRow: {
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 20,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: palette.kimitoBlueSoft,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.success,
  },
  statusText: {
    color: palette.kimitoBlue,
    fontWeight: "800",
    letterSpacing: 0,
  },
  accountName: {
    minWidth: 0,
    flexShrink: 1,
    color: color.textPrimary,
    fontWeight: "800",
    letterSpacing: 0,
  },
  metaRow: {
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  metaPill: {
    minWidth: 0,
    maxWidth: "100%",
    flexShrink: 1,
    minHeight: 23,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
  },
  metaLabel: {
    color: palette.kimitoInkMuted,
    fontWeight: "700",
    letterSpacing: 0,
  },
  metaValue: {
    minWidth: 0,
    color: color.textPrimary,
    fontWeight: "800",
    letterSpacing: 0,
  },
  metaValueShrink: {
    flexShrink: 1,
  },
  followersValue: {
    color: palette.kimitoBlue,
  },
});
