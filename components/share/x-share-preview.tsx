/**
 * 「X でシェアするとこう見える」プレビュー（2026-12-01 りんくさん）。
 *
 * ライブ配信で自分のカメラ映りを確かめるように、投稿する前に「タイムラインでの見え方」を
 * 自分の画面で確かめられるようにする。
 *
 * ★別デザインを作らない: カード画像は usePrefetchedShareCard が先回りで作った本物
 *   （/s/<id> の og:image と同じ自分のドメインの URL）をそのまま表示する。本文も buildMyLocationShareText と同じ。
 *   OGP の仕様（地図全面＋ピン＋「〇〇にいるよ」＋左上バッジ）は CLAUDE.md ディレクティブ 0.7。
 * ★場所はぼかさない。ここでも何も加工しない。
 */
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { normalizeTwitterAvatarUrl } from "@/lib/profile-image";
import MaterialIcons from "@/lib/icons/material-icons";
import { buildMyLocationShareText } from "@/lib/share";
import { navigate } from "@/lib/navigation/app-routes";
import type { ShareCardPreview } from "@/hooks/use-prefetched-share-card";
import { borderRadius, color, palette, spacing } from "@/theme/tokens";

/** X の見た目に寄せるための色（X の UI 色。アプリのトークンとは別物なのでここに閉じる） */
const X_TEXT = "#0F1419";
const X_MUTED = "#536471";
const X_LINK = "#1D9BF0";
const X_BORDER = "#CFD9DE";

type XSharePreviewProps = {
  preview: ShareCardPreview;
  /** 先回りの結果に地名が無いときの予備（チェックイン直後の市区町村など） */
  fallbackAreaLabel?: string | null;
  /** 本文に入れる通りの名前（チェックイン完了画面だけ。取れたときだけ） */
  streetName?: string | null;
  userName: string;
  userHandle?: string | null;
  userImageUrl?: string | null;
  /** 作れなかったときは何も出さない（マイページ: まだ足あとが無い人に失敗表示を見せない） */
  hideOnError?: boolean;
  testID?: string;
};

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

function hostOf(url: string): string {
  const m = url.match(/^https?:\/\/([^/]+)/);
  return m ? m[1] : "surechigai.kimito.link";
}

export function XSharePreview({
  preview,
  fallbackAreaLabel,
  streetName,
  userName,
  userHandle,
  userImageUrl,
  hideOnError,
  testID,
}: XSharePreviewProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (preview.status === "idle") return null;
  if (preview.status === "error" && hideOnError) return null;
  // ★足あとが1件も無いと地図カードを作れない。紺の既定画像（仕様違反）は見せず、記録へ案内する（2026-12-10）。
  if (preview.status === "no-location") {
    return (
      <View style={styles.wrap} testID={testID ? `${testID}-no-location` : undefined}>
        <View style={styles.headerRow}>
          <MaterialIcons name="visibility" size={16} color={palette.kimitoBlue} />
          <Text style={styles.headerText}>𝕏 でシェアすると、こう見えます</Text>
        </View>
        <View style={styles.noLocationBox}>
          <MaterialIcons name="place" size={28} color={palette.kimitoOrange} />
          <Text style={styles.noLocationTitle}>まだ足あとがありません</Text>
          <Text style={styles.noLocationText}>
            現在地を記録すると、ここに「〇〇にいるよ」の地図カードが出ます。
          </Text>
          <View style={styles.noLocationButtonBg}>
            <Pressable
              onPress={() => navigate.toCheckinTab()}
              accessibilityRole="button"
              accessibilityLabel="現在地を記録する"
              style={styles.noLocationButton}
            >
              <Text style={styles.noLocationButtonText}>現在地を記録する</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  const ready = preview.status === "ready" ? preview : null;
  const imageFailed = !!ready?.imageUrl && failedUrl === ready.imageUrl;
  const areaLabel = ready?.areaLabel ?? fallbackAreaLabel ?? undefined;
  const { text, hashtags } = buildMyLocationShareText(areaLabel ?? undefined, streetName);

  return (
    <View style={styles.wrap} testID={testID} accessibilityLabel="Xでシェアしたときの見え方のプレビュー">
      <View style={styles.headerRow}>
        <MaterialIcons name="visibility" size={16} color={palette.kimitoBlue} />
        <Text style={styles.headerText}>𝕏 でシェアすると、こう見えます</Text>
      </View>

      <View style={styles.post}>
        <View style={styles.avatarCol}>
          {userImageUrl ? (
            <Image source={{ uri: normalizeTwitterAvatarUrl(userImageUrl) ?? userImageUrl }} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarFallbackText}>{(userName || "?").slice(0, 1)}</Text>
            </View>
          )}
        </View>
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {userName}
            </Text>
            {userHandle ? (
              <Text style={styles.handle} numberOfLines={1}>
                @{userHandle} · いま
              </Text>
            ) : null}
          </View>
          <Text style={styles.text}>
            {text}{" "}
            {ready ? <Text style={styles.link}>{displayUrl(ready.url)} </Text> : null}
            {hashtags.map((h) => (
              <Text key={h} style={styles.link}>
                #{h}{" "}
              </Text>
            ))}
          </Text>

          <View style={styles.card}>
            {ready?.imageUrl && !imageFailed ? (
              <Image
                source={{ uri: ready.imageUrl }}
                style={styles.cardImage}
                contentFit="cover"
                transition={200}
                accessibilityLabel={`${areaLabel ?? "現在地"}の地図カード`}
                onError={() => setFailedUrl(ready.imageUrl)}
              />
            ) : (
              <View style={[styles.cardImage, styles.cardPlaceholder]}>
                {preview.status === "loading" ? (
                  <>
                    <ActivityIndicator color={palette.kimitoBlue} />
                    <Text style={styles.placeholderText}>地図カードを作っています…</Text>
                  </>
                ) : (
                  <Text style={styles.placeholderText}>
                    カードを用意できませんでした。シェアを押すと作り直します
                  </Text>
                )}
              </View>
            )}
          </View>
          <Text style={styles.from}>{ready ? hostOf(ready.url) : "surechigai.kimito.link"} から</Text>
        </View>
      </View>

      <Text style={styles.note}>
        投稿前の 𝕏 の下書きにも、この地図カードがそのまま出ます。ピンの位置を確かめてから投稿してください。
      </Text>
    </View>
  );
}

const AVATAR = 40;

const styles = StyleSheet.create({
  noLocationBox: {
    alignItems: "center",
    gap: 8,
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: palette.white,
  },
  noLocationTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: color.textPrimary,
  },
  noLocationText: {
    fontSize: 13,
    lineHeight: 20,
    color: color.textSecondary,
    textAlign: "center",
  },
  // 背景色は外側の View に置く（ボタン自身の背景が描かれない不具合が起きても、色が消えないように）
  noLocationButtonBg: {
    marginTop: 4,
    borderRadius: 999,
    backgroundColor: palette.kimitoOrange,
  },
  noLocationButton: {
    minHeight: 44,
    paddingHorizontal: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  noLocationButtonText: {
    color: palette.white,
    fontSize: 15,
    fontWeight: "800",
  },
  wrap: {
    width: "100%",
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerText: {
    fontSize: 13,
    fontWeight: "700",
    color: palette.kimitoBlue,
  },
  post: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: X_BORDER,
    borderRadius: borderRadius.xl,
    backgroundColor: palette.white,
  },
  avatarCol: {
    width: AVATAR,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
  },
  avatarFallback: {
    backgroundColor: palette.kimitoBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    color: color.textWhite,
    fontWeight: "700",
    fontSize: 16,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "700",
    color: X_TEXT,
  },
  handle: {
    flexShrink: 1,
    fontSize: 14,
    color: X_MUTED,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
    color: X_TEXT,
  },
  link: {
    color: X_LINK,
  },
  card: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: X_BORDER,
    borderRadius: borderRadius.xl,
    overflow: "hidden",
  },
  cardImage: {
    width: "100%",
    aspectRatio: 1200 / 630,
  },
  cardPlaceholder: {
    backgroundColor: "#F7F9F9",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  placeholderText: {
    fontSize: 13,
    color: X_MUTED,
    textAlign: "center",
  },
  from: {
    fontSize: 13,
    color: X_MUTED,
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    color: color.textMuted,
  },
});
