/**
 * マイページの「足あとを地図ツール用に書き出す（GPX / GeoJSON）」行。プレミアム機能。
 *
 * docs/ENTITLEMENTS.md: プレミアムの効果は Web だけ（アプリ内課金で同じ商品を出すまで）。
 * そのため Web 以外では何も描かない。プレミアムでない人にも描かない
 * （1画面1商業訴求のルール。プレミアムへの入口はマイページの「プレミアム」行が担う）。
 *
 * ★tRPC を使うので、認証済みマイページ（tRPC Provider の内側）でだけ使う。
 */
import React, { useCallback, useState } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { trpc } from "@/lib/trpc";
import { canUseFeature, useIsPremium } from "@/lib/premium-features";
import { color } from "@/theme/tokens";
import MaterialIcons from "@/lib/icons/material-icons";
import { styles } from "@/components/mypage/mypage-screen-styles";
import {
  buildTrailGeoJson,
  buildTrailGpx,
  trailExportFilename,
  type ExportableTrailPoint,
} from "@/modules/encounter/core/trail-export";

/** 足あとが極端に多くても止まるように（2000件×100回=20万件）。JSON 書き出しと同じ上限 */
const MAX_PAGES = 100;

type Format = "gpx" | "geojson";

export function TrailExportRow() {
  if (Platform.OS !== "web") return null;
  return <TrailExportRowWeb />;
}

function TrailExportRowWeb() {
  const { isPremium } = useIsPremium();
  const utils = trpc.useUtils();
  const [busy, setBusy] = useState<Format | null>(null);

  const download = useCallback(
    async (format: Format) => {
      // ブラウザの保存（document）を使うので Web 以外では何もしない（Hermes に document は無い）
      if (Platform.OS !== "web" || busy) return;
      setBusy(format);
      try {
        const points: ExportableTrailPoint[] = [];
        let cursor = 0;
        for (let i = 0; i < MAX_PAGES; i++) {
          const page = await utils.premium.exportTrailPage.fetch({ cursor });
          points.push(...page.points);
          if (page.nextCursor === null) break;
          cursor = page.nextCursor;
        }
        const content = format === "gpx" ? buildTrailGpx(points) : buildTrailGeoJson(points);
        const type = format === "gpx" ? "application/gpx+xml" : "application/geo+json";
        const url = URL.createObjectURL(new Blob([content], { type }));
        const a = document.createElement("a");
        a.href = url;
        a.download = trailExportFilename(format, new Date());
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch {
        Alert.alert("エラー", "書き出しに失敗しました。時間をおいてもう一度お試しください。");
      } finally {
        setBusy(null);
      }
    },
    [busy, utils],
  );

  if (!canUseFeature("export", isPremium)) return null;

  return (
    <View style={styles.menuItem} testID="mypage-trail-export">
      <MaterialIcons name="map" size={20} color={color.accentIndigo} style={{ marginRight: 12 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.menuItemText, { color: color.textPrimary }]}>
          足あとを地図ツール用に書き出す
        </Text>
        <Text style={{ color: color.textMuted, fontSize: 12, marginTop: 2 }}>
          全期間・正確な場所が入ります。共有するときは気をつけてください
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {(["gpx", "geojson"] as const).map((format) => (
            <Pressable
              key={format}
              onPress={() => void download(format)}
              disabled={busy !== null}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: color.accentIndigo,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed || busy !== null ? 0.7 : 1,
              })}
            >
              <Text style={{ color: color.accentIndigo, fontSize: 14, fontWeight: "700" }}>
                {busy === format ? "書き出し中…" : format === "gpx" ? "GPX" : "GeoJSON"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
