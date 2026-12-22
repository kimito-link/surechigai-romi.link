/**
 * アプリが古い版のとき、画面の下に「新しい版のアプリがあります」と出す。Web では何もしない。
 * 決まりと取得は lib/app-update/store-update.ts の冒頭。起動のたびに1回だけ確かめる。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "@/theme/tokens/palette";
import {
  STORE_UPDATE_DISMISS_KEY,
  currentPlatform,
  decideStoreUpdate,
  fetchAppStoreVersion,
  fetchStoreUpdateConfig,
  installedVersion,
  openStorePage,
  type StorePlatform,
  type StoreUpdatePrompt as StoreUpdateDecision,
} from "@/lib/app-update/store-update";

type Shown = StoreUpdateDecision & { platform: StorePlatform };

async function findPrompt(): Promise<Shown | null> {
  const platform = currentPlatform();
  if (!platform) return null;
  const [config, dismissed] = await Promise.all([
    fetchStoreUpdateConfig(),
    AsyncStorage.getItem(STORE_UPDATE_DISMISS_KEY).catch(() => null),
  ]);
  const storeVersion = platform === "ios" ? await fetchAppStoreVersion() : (config.androidLiveVersion ?? null);
  const prompt = decideStoreUpdate(platform, installedVersion(), storeVersion, config, dismissed);
  return prompt ? { ...prompt, platform } : null;
}

export function StoreUpdateBanner() {
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let alive = true;
    findPrompt()
      .then((p) => {
        if (alive) setShown(p);
      })
      .catch(() => {
        // 版の確認に失敗しても何も出さない
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!shown) return null;
  const required = shown.kind === "required";

  const card = (
    <View
      accessibilityRole="alert"
      testID="app-update-prompt"
      style={{
        width: "100%",
        maxWidth: 448,
        padding: 16,
        borderRadius: 16,
        backgroundColor: palette.white,
        borderWidth: 1,
        borderColor: palette.gray300,
        shadowColor: palette.black,
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
      }}
    >
      <Text style={{ fontSize: 16, fontWeight: "700", color: palette.kimitoBlue }}>
        {required ? "アプリの更新が必要です" : "新しい版のアプリがあります"}
      </Text>
      {shown.note ? <Text style={{ marginTop: 4, fontSize: 14, color: palette.gray900 }}>{shown.note}</Text> : null}
      {required ? (
        <Text style={{ marginTop: 4, fontSize: 14, color: palette.gray800 }}>この版のままでは使えません。</Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        {required ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void AsyncStorage.setItem(STORE_UPDATE_DISMISS_KEY, shown.dismissKey).catch(() => undefined);
              setShown(null);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: palette.gray300,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: "700", color: palette.kimitoBlue }}>あとで</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void openStorePage(shown.platform).catch(() => undefined);
          }}
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: 10,
            backgroundColor: palette.kimitoBlue,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: palette.white }}>更新する</Text>
        </Pressable>
      </View>
    </View>
  );

  if (required) {
    return (
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1000,
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          backgroundColor: palette.overlayDark,
        }}
      >
        {card}
      </View>
    );
  }
  // 下のタブバー（約 64px）の上に出してメニューを隠さない。
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 72, zIndex: 1000, alignItems: "center" }}
    >
      {card}
    </View>
  );
}
