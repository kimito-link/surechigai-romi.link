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
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, palette, contentMaxWidth, borderRadius, spacing } from "@/theme/tokens";
import { useNearbyRide } from "@/hooks/use-nearby-ride";
import { googleMapsNearbyUrl, googleMapsPlaceUrl, nearbyRideOpenUrl, toiletReportText, toiletSearchUrl, TOILET_HASHTAG, NEARBY_RIDE_SITE, type NearbyRideItem } from "@/lib/nearby-ride/types";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { shareToTwitter, prepareSharePopup } from "@/lib/share";

type Props = {
  lat: number;
  lng: number;
  placeLabel: string | null;
  /** 見出し。既定は「この近くの乗りもの・トイレ」 */
  heading?: string;
  /** 「地図で全部見る」の utm_campaign（どの画面から来たか） */
  campaign?: string;
  /** 「近くのおいしい店」を出さない（チェックイン画面ではグルメ欄 CheckinFoodShare が持つ） */
  hideFoodLink?: boolean;
  testID?: string;
};

/** 外出先で「近くにあったら便利」なもの。並びは困りごと調査（充電・荷物・お金・車・子連れ）の順。 */
const MORE_NEARBY = [
  { id: "charge", label: "スマホ充電", q: "ChargeSPOT" },
  { id: "locker", label: "コインロッカー", q: "コインロッカー" },
  { id: "atm", label: "ATM", q: "ATM" },
  { id: "gas", label: "ガソリンスタンド", q: "ガソリンスタンド" },
  { id: "parking", label: "駐車場", q: "駐車場" },
  { id: "nursing", label: "授乳室", q: "授乳室" },
] as const;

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
  heading = "この近くの乗りもの・トイレ",
  campaign = "checkin",
  hideFoodLink = false,
  testID = "checkin-nearby-ride",
}: Props) {
  const state = useNearbyRide(lat, lng);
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
      {/* ほかにも近くを探す（2026-12-05 りんくさん「ガソリンスタンドとか」「みんながあったら便利なこと」）。
          公開データが無い・ばらつくものは Google マップ検索に渡すだけ（データを持たない・費用0）。 */}
      <Text style={styles.moreLead}>ほかにも近くを探す（Google マップ）</Text>
      <View style={styles.actions}>
        {MORE_NEARBY.map((m) => (
          <Pressable
            key={m.q}
            onPress={() => void openExternalUrl(googleMapsNearbyUrl(lat, lng, m.q))}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            accessibilityRole="link"
            accessibilityLabel={`近くの${m.label}（Google マップ）`}
            testID={`${testID}-more-${m.id}`}
          >
            <Text style={styles.chipText}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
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
  moreLead: { marginTop: spacing.sm, color: color.textSecondary, fontSize: 13 },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  chipText: { color: color.accentPrimary, fontSize: 13, fontWeight: "700" },
  pressed: { opacity: 0.85 },
  credits: { color: color.textMuted, fontSize: 11, lineHeight: 16 },
});
