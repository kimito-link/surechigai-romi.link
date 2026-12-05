/**
 * チェックインした場所の「この近くの乗りもの・トイレ」。
 *
 * 姉妹サービス nearby-ride-map（https://nearby-ride-map.vercel.app）のデータを、
 * /api/nearby-ride 経由で近い順に数件だけ出す。全部見る・空き状況の詳細は nearby-ride-map へ。
 * 感想などの書き込みはアプリ内に作らず X に任せる（CLAUDE.md 設計原則4: 交流はXに委譲）。
 *
 * ★取れない・近くに無いときも見出しと「地図で全部見る」は残す（2026-12-02 りんくさん
 *   「ぱっと見てわからない機能は無いのと同じ」。黙って消すと機能があることに気づけない）。
 *   読み込み中だけは何も出さない（チェックインの主役を邪魔しない）。
 * ★出典（CC BY など）は表示を省かない（ライセンスの条件）。
 */
import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, palette, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { useNearbyRide } from "@/hooks/use-nearby-ride";
import { googleMapsNearbyUrl, googleMapsPlaceUrl, nearbyRideOpenUrl, toiletReportText, toiletSearchUrl, TOILET_HASHTAG, NEARBY_RIDE_SITE, type NearbyRideItem } from "@/lib/nearby-ride/types";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { shareToTwitter, prepareSharePopup } from "@/lib/share";
import { JIMOTO_HASHTAG, JIMOTO_KINDS, jimotoPostText, jimotoSearchUrl, type JimotoKind } from "@/lib/jimoto/x-posts";
import { NearbyMoreSearch } from "@/components/checkin/nearby-more-search";

type Props = {
  lat: number;
  lng: number;
  placeLabel: string | null;
  /**
   * 市区町村名（ご近所投稿の地名・検索語）。placeLabel は住所や店名が入りうるので使わない。
   * 無ければ本文は「このあたり」。
   */
  municipality?: string | null;
  /** 見出し。既定は「この近くの乗りもの・トイレ」 */
  heading?: string;
  /** 「地図で全部見る」の utm_campaign（どの画面から来たか） */
  campaign?: string;
  /** 「近くのおいしい店」を出さない（チェックイン画面ではグルメ欄 CheckinFoodShare が持つ） */
  hideFoodLink?: boolean;
  testID?: string;
};

function Row({ item }: { item: NearbyRideItem }) {
  const isToilet = item.kind === "toilet";
  return (
    <View style={styles.row}>
      <View style={[styles.icon, isToilet ? styles.iconToilet : styles.iconRide]}>
        <Text style={styles.iconText}>{isToilet ? "WC" : "乗"}</Text>
      </View>
      <View style={styles.rowMain}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          歩いて{item.walkMin}分・{item.sub}
        </Text>
      </View>
      {!isToilet ? (
        <Text style={[styles.count, item.available === 0 && styles.countZero]}>
          {item.available == null ? "台数不明" : `空き${item.available}台`}
        </Text>
      ) : null}
    </View>
  );
}

export function CheckinNearbyRide({
  lat,
  lng,
  placeLabel,
  municipality = null,
  heading = "この近くの乗りもの・トイレ",
  campaign = "checkin",
  hideFoodLink = false,
  testID = "checkin-nearby-ride",
}: Props) {
  const state = useNearbyRide(lat, lng);
  // ご近所の3択は最初は畳む（チェックインの主役を邪魔しない）
  const [jimotoOpen, setJimotoOpen] = useState(false);
  if (state === "loading") return null;
  const result = state === "error" ? null : state;
  const rides = result?.rides ?? [];
  const toilets = result?.toilets ?? [];
  const areas = result?.areas ?? [];
  const credits = result?.credits ?? [];
  const isEmpty = rides.length === 0 && toilets.length === 0 && areas.length === 0;

  const onPost = () => {
    const where = placeLabel ? `${placeLabel}で` : "";
    const popup = prepareSharePopup();
    void shareToTwitter(`${where}使った乗りもの・トイレの感想: `, NEARBY_RIDE_SITE, ["近くの乗りもの", "君斗りんくのすれ違ひ通信"], { popup });
  };

  // ご近所のゆずります・さがしてます・手伝って。投稿も閲覧も 𝕏 で完結（lib/jimoto/x-posts.ts）
  const onJimoto = (kind: JimotoKind) => {
    const popup = prepareSharePopup();
    // 場所はぼかさない: チェックインした場所の名前と、その場所の地図リンク（トイレ情報と同じ）
    void shareToTwitter(jimotoPostText(kind, municipality, placeLabel), googleMapsPlaceUrl(lat, lng), [JIMOTO_HASHTAG, "君斗りんくのすれ違ひ通信"], { popup });
  };
  const onReportToilet = () => {
    const popup = prepareSharePopup();
    void shareToTwitter(toiletReportText(placeLabel), googleMapsPlaceUrl(lat, lng), [TOILET_HASHTAG, "君斗りんくのすれ違ひ通信"], { popup });
  };

  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.headingRow}>
        <View style={[styles.icon, styles.iconRide]}>
          <Text style={styles.iconText}>乗</Text>
        </View>
        <View style={[styles.icon, styles.iconToilet]}>
          <Text style={styles.iconText}>WC</Text>
        </View>
        <Text style={styles.heading}>{heading}</Text>
      </View>
      {isEmpty ? (
        <Text style={styles.empty}>
          歩いて行ける範囲に、シェアサイクルや公衆トイレのデータが見つかりませんでした。地図で周りを探せます。
        </Text>
      ) : null}
      {rides.map((r, i) => (
        <Row key={`r${i}`} item={r} />
      ))}
      {areas.length > 0 ? (
        <Text style={styles.areas}>{areas.join("・")}のエリア内です（場所はアプリで確認）</Text>
      ) : null}
      {toilets.map((t, i) => (
        <Row key={`t${i}`} item={t} />
      ))}
      <View style={styles.actions}>
        <Pressable
          onPress={() => void openExternalUrl(nearbyRideOpenUrl(campaign))}
          style={({ pressed }) => [styles.button, styles.buttonPrimary, pressed && styles.pressed]}
          accessibilityRole="link"
        >
          <MaterialIcons name="map" size={16} color={color.textOnAccent} />
          <Text style={styles.buttonPrimaryText}>地図で全部見る</Text>
        </Pressable>
        {hideFoodLink ? null : (
        <Pressable
          onPress={() => void openExternalUrl(googleMapsNearbyUrl(lat, lng))}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="link"
          testID={`${testID}-google-food`}
        >
          <Text style={styles.buttonGhostText}>近くのおいしい店（Google マップ）</Text>
        </Pressable>
        )}
        <Pressable
          onPress={() => void openExternalUrl(googleMapsNearbyUrl(lat, lng, "コンビニ"))}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="link"
          testID={`${testID}-google-konbini`}
        >
          <Text style={styles.buttonGhostText}>近くのコンビニ（Google マップ）</Text>
        </Pressable>
      </View>
      {/* ほかにも近くを探す（充電・ATM・ガソリンスタンドなど）。最初は畳んでおき、押すと開く。 */}
      <NearbyMoreSearch lat={lat} lng={lng} testID={`${testID}-more`} />
      {/* トイレ情報（借りられるか・ウォシュレット・便座除菌）は公開データに無いので、使った人が X で教え合う。
          投稿も閲覧も X で完結（りんくさん 2026-12-02「投稿はXですべて簡潔」）。 */}
      <Text style={styles.toiletLead}>このトイレ、借りられた？ウォシュレットや便座除菌は？ X で教え合えます</Text>
      <View style={styles.actions}>
        <Pressable
          onPress={onReportToilet}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="button"
          testID={`${testID}-toilet-report`}
        >
          <Text style={styles.buttonGhostText}>トイレ情報を X で教える</Text>
        </Pressable>
        <Pressable
          onPress={() => void openExternalUrl(toiletSearchUrl(placeLabel))}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="link"
          testID={`${testID}-toilet-search`}
        >
          <Text style={styles.buttonGhostText}>みんなのトイレ情報を X で見る</Text>
        </Pressable>
        {isEmpty ? null : (
        <Pressable
          onPress={onPost}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonGhostText}>Xで感想をつぶやく</Text>
        </Pressable>
        )}
      </View>
      {/* 地元のやりとり。相手の人柄は 𝕏 のプロフィールと投稿で確かめてもらう（2026-12-05 りんくさん）。
          運営は仲立ちしない。最初は畳み、押したら3択と検索を出す。 */}
      <View style={styles.actions}>
        <Pressable
          onPress={() => setJimotoOpen((v) => !v)}
          style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityState={{ expanded: jimotoOpen }}
          testID={`${testID}-jimoto-toggle`}
        >
          <MaterialIcons name={jimotoOpen ? "expand-less" : "expand-more"} size={16} color={color.accentPrimary} />
          <Text style={styles.buttonGhostText}>ご近所でやりとり（ゆずる・さがす・手伝って）</Text>
        </Pressable>
      </View>
      {jimotoOpen ? (
        <>
          <Text style={styles.jimotoLead}>
            いまいる場所と地図つきで 𝕏 に出ます。相手の人柄は 𝕏 の投稿を参考に。あやしいと思ったら通報・ブロックを
          </Text>
          <View style={styles.actions}>
            {JIMOTO_KINDS.map((k) => (
              <Pressable
                key={k.id}
                onPress={() => onJimoto(k.id)}
                style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
                accessibilityRole="button"
                testID={`${testID}-jimoto-${k.id}`}
              >
                <Text style={styles.buttonGhostText}>{k.label}を X に</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => void openExternalUrl(jimotoSearchUrl(municipality))}
              style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
              accessibilityRole="link"
              testID={`${testID}-jimoto-search`}
            >
              <Text style={styles.buttonGhostText}>この近くのジモト投稿を X で見る</Text>
            </Pressable>
          </View>
        </>
      ) : null}
      {credits.length > 0 ? <Text style={styles.credits}>出典: {credits.join(" / ")}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    alignSelf: "center",
    backgroundColor: color.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    padding: spacing.lg,
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  heading: {
    flex: 1,
    color: color.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  toiletLead: { color: color.textSecondary, fontSize: 12, marginTop: spacing.xs },
  jimotoLead: { color: color.textSecondary, fontSize: 12, lineHeight: 18 },
  empty: { color: color.textSecondary, fontSize: 13, lineHeight: 19 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: palette.kimitoBorderSoft,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { color: color.textOnAccent, fontSize: 11, fontWeight: "800" },
  iconRide: { backgroundColor: color.accentPrimary },
  iconToilet: { backgroundColor: color.accentAlt },
  rowMain: { flex: 1, minWidth: 0 },
  name: { color: color.textPrimary, fontSize: 14, fontWeight: "700" },
  sub: { color: color.textMuted, fontSize: 12 },
  count: { color: color.textPrimary, fontSize: 13, fontWeight: "800" },
  countZero: { color: color.textMuted },
  areas: { color: color.textSecondary, fontSize: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: borderRadius.md,
  },
  buttonPrimary: { backgroundColor: color.accentPrimary },
  buttonPrimaryText: { color: color.textOnAccent, fontSize: 14, fontWeight: "700" },
  buttonGhost: { borderWidth: 1, borderColor: color.accentPrimary, backgroundColor: color.surface },
  buttonGhostText: { color: color.accentPrimary, fontSize: 14, fontWeight: "700" },
  pressed: { opacity: 0.85 },
  credits: { color: color.textMuted, fontSize: 11, lineHeight: 16 },
});
