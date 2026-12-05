/**
 * 「ほかにも近くを探す」— 充電・ロッカー・ATM・ガソリンスタンド・駐車場・授乳室を Google マップ検索で開く。
 *
 * 2026-12-05 りんくさん「ガソリンスタンドとか」「みんながあったら便利なこと」。
 * 公開データが無い・ばらつくものは Google マップ検索に渡すだけ（データを持たない・費用0）。
 * ★最初は畳んでおき、押すと6つのチップが開く（チェックインの主役を邪魔しない）。
 *   畳んでいても見出しボタンに「充電・ATM・ガソリンスタンドなど」と書き、機能があることは分かるようにする。
 */
import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { color, borderRadius, spacing } from "@/theme/tokens";
import { googleMapsNearbyUrl } from "@/lib/nearby-ride/types";
import { openExternalUrl } from "@/lib/navigation/external-links";

type Props = {
  lat: number;
  lng: number;
  /** 開閉ボタンは `${testID}-toggle`、各チップは `${testID}-${id}` */
  testID?: string;
};

/** 外出先で「近くにあったら便利」なもの。並びは困りごと調査（充電・荷物・お金・車・子連れ）の順。 */
const MORE_NEARBY = [
  // ChargeSPOT だけだと1社に寄るので、一般的な言い方で探す（ラベルは「スマホ充電」のまま）
  { id: "charge", label: "スマホ充電", q: "モバイルバッテリー レンタル" },
  { id: "locker", label: "コインロッカー", q: "コインロッカー" },
  { id: "atm", label: "ATM", q: "ATM" },
  { id: "gas", label: "ガソリンスタンド", q: "ガソリンスタンド" },
  { id: "parking", label: "駐車場", q: "駐車場" },
  { id: "nursing", label: "授乳室", q: "授乳室" },
] as const;

export function NearbyMoreSearch({ lat, lng, testID = "nearby-more-search" }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.wrap} testID={testID}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`${testID}-toggle`}
      >
        <Text style={styles.toggleText}>ほかにも近くを探す（充電・ATM・ガソリンスタンドなど）</Text>
        <MaterialIcons name={open ? "expand-less" : "expand-more"} size={20} color={color.accentPrimary} />
      </Pressable>
      {open ? (
        <View style={styles.chips}>
          {MORE_NEARBY.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => void openExternalUrl(googleMapsNearbyUrl(lat, lng, m.q))}
              style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              accessibilityRole="link"
              accessibilityLabel={`近くの${m.label}（Google マップ）`}
              testID={`${testID}-${m.id}`}
            >
              <Text style={styles.chipText}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.sm, gap: spacing.xs },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  toggleText: { flex: 1, color: color.accentPrimary, fontSize: 13, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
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
});
