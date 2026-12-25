/**
 * ヘッダー右上の「やること」ボタン（iOS / Android のみ）。
 *
 * ストアに新しい版が出ているあいだ、ベルに赤い印を付け、押すと「やること」に
 * 「すれ違ひ通信をバージョンアップしてください」を出す。「更新する」でストアを開く
 * （Android は Play のアプリ内更新）。起動時のダイアログを「あとで」で閉じても、
 * 更新するまでここには残る（2026-12-25 りんくさん: ココナラのヘッダーの形）。
 *
 * Web は常に最新が配信されるので何も描かない。版の確認に失敗したときも何も描かない。
 */
import { useState, useSyncExternalStore } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { Modal } from "@/components/ui/modal";
import {
  getPendingStoreUpdate,
  openStore,
  subscribePendingStoreUpdate,
} from "@/lib/notifications/native-store-update";
import { pendingUpdateTodoCopy } from "@/shared/store-update";
import { palette } from "@/theme/tokens";

const noop = () => () => undefined;
const none = () => null;

export function HeaderUpdateTodo() {
  const isNative = Platform.OS === "ios" || Platform.OS === "android";
  const pending = useSyncExternalStore(
    isNative ? subscribePendingStoreUpdate : noop,
    isNative ? getPendingStoreUpdate : none,
    none,
  );
  const [open, setOpen] = useState(false);

  if (!pending) return null;
  const copy = pendingUpdateTodoCopy(pending);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="やること 1件: すれ違ひ通信をバージョンアップしてください"
        hitSlop={4}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <MaterialIcons name="notifications" size={22} color={palette.kimitoBlue} />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>1</Text>
        </View>
      </Pressable>

      {/* 共通 Modal の title は白文字（暗い面向け）で白い面では読めないため、見出しは中に置く */}
      <Modal visible={open} onClose={() => setOpen(false)} type="bottom">
        <Text style={styles.heading} accessibilityRole="header">
          やること
        </Text>
        <View style={styles.item}>
          <MaterialIcons name="system-update" size={28} color={palette.kimitoOrange} />
          <View style={styles.itemText}>
            <Text style={styles.itemTitle}>{copy.title}</Text>
            <Text style={styles.itemBody}>{copy.body}</Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            setOpen(false);
            void openStore(pending.platform);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>{copy.action}</Text>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: "#00427B33",
  },
  pressed: { opacity: 0.75 },
  badge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: palette.red500,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.white,
  },
  badgeText: { color: palette.white, fontSize: 10, fontWeight: "700", lineHeight: 12 },
  heading: { fontSize: 18, fontWeight: "700", color: palette.kimitoBlue, marginBottom: 4 },
  item: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#00427B1F",
  },
  itemText: { flex: 1, gap: 4 },
  itemTitle: { fontSize: 16, fontWeight: "700", color: palette.kimitoBlue },
  itemBody: { fontSize: 14, lineHeight: 21, color: "#334155" },
  action: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: palette.kimitoOrange,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { color: palette.white, fontSize: 16, fontWeight: "700" },
});
