/**
 * マイページの「足あとを書き出す（JSON）」行。無料（docs/ENTITLEMENTS.md、2026-12-05 課金会議）。
 *
 * Web はその場でファイルを保存する。アプリにはファイル保存の仕組み（expo-sharing 等）を
 * 入れていないので、Web 版のマイページで書き出すよう案内する。
 * 課金の文言は入れない（iOS でも出すため）。
 *
 * ★tRPC を使うので、認証済みマイページ（tRPC Provider の内側）でだけ使う。
 */
import React, { useCallback, useState } from "react";
import { Alert, Linking, Platform, Pressable, Text, View } from "react-native";
import { trpc } from "@/lib/trpc";
import { color } from "@/theme/tokens";
import MaterialIcons from "@/lib/icons/material-icons";
import { APP_ORIGIN } from "@/lib/site-urls";
import { styles } from "@/components/mypage/mypage-screen-styles";
import {
  buildDataExportFile,
  dataExportFilename,
  type ExportedLocation,
  type ExportedVisitedArea,
} from "@/modules/encounter/core/data-export";

/** 足あとが極端に多くても止まるように（2000件×100回=20万件） */
const MAX_PAGES = 100;

export function DataExportRow() {
  const utils = trpc.useUtils();
  const [busy, setBusy] = useState(false);

  const onPress = useCallback(async () => {
    if (busy) return;
    if (Platform.OS !== "web") {
      Alert.alert(
        "足あとの書き出し",
        "書き出しはブラウザ版のマイページから行えます。同じアカウントでログインしてください。",
        [
          { text: "閉じる", style: "cancel" },
          { text: "ブラウザで開く", onPress: () => void Linking.openURL(`${APP_ORIGIN}/mypage`) },
        ],
      );
      return;
    }
    setBusy(true);
    try {
      const locations: ExportedLocation[] = [];
      let areas: ExportedVisitedArea[] = [];
      let cursor = 0;
      for (let i = 0; i < MAX_PAGES; i++) {
        const page = await utils.zukan.exportMyData.fetch({ cursor });
        locations.push(...page.locations);
        if (page.visitedAreas) areas = page.visitedAreas;
        if (page.nextCursor === null) break;
        cursor = page.nextCursor;
      }
      const now = new Date();
      const file = buildDataExportFile(now, locations, areas);
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = dataExportFilename(now);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      Alert.alert("エラー", "書き出しに失敗しました。時間をおいてもう一度お試しください。");
    } finally {
      setBusy(false);
    }
  }, [busy, utils]);

  return (
    <Pressable
      onPress={() => void onPress()}
      disabled={busy}
      style={({ pressed }) => [styles.menuItem, (pressed || busy) && { opacity: 0.7 }]}
      accessibilityRole="button"
      testID="mypage-data-export"
    >
      <MaterialIcons name="download" size={20} color={color.accentIndigo} style={{ marginRight: 12 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.menuItemText, { color: color.textPrimary }]}>
          {busy ? "書き出し中…" : "足あとを書き出す（JSON・無料）"}
        </Text>
        <Text style={{ color: color.textMuted, fontSize: 11, marginTop: 2 }}>
          全期間の正確な場所が入ります。共有するときは気をつけてください
        </Text>
      </View>
    </Pressable>
  );
}
