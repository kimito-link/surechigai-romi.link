/**
 * グローバルメニュー
 * 君斗りんくのすれ違ひ通信: シンプルなナビゲーションメニュー
 */
import { useRef, useState } from "react";
import { color, palette } from "@/theme/tokens";
import { View, Text, Modal, Pressable, ScrollView, Platform } from "react-native";
import { Link } from "expo-router";
import { navigate } from "@/lib/navigation";
import MaterialIcons from "@/lib/icons/material-icons";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { UserAccountChip } from "@/components/molecules/user-account-chip";
import { LogoutConfirmModal } from "@/components/molecules/logout-confirm-modal";
import { useTextScale } from "@/lib/text-scale";
import * as Haptics from "expo-haptics";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isNativeAppShell } from "@/lib/native-app-shell";
import { yearReviewSeasonYear } from "@/modules/encounter/core/year-review-season";

const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

interface GlobalMenuProps {
  isVisible: boolean;
  onClose: () => void;
}

const TAB_SHORTCUTS = [
  { icon: "home", label: "ポスト", path: "/(tabs)" },
  { icon: "groups", label: "みんなの居場所", path: "/(tabs)/nearby" },
  { icon: "location-on", label: "現在地", path: "/(tabs)/checkin" },
  { icon: "public", label: "さがす", path: "/(tabs)/zukan" },
  { icon: "map", label: "軌跡", path: "/(tabs)/map" },
  { icon: "person", label: "マイページ", path: "/(tabs)/mypage" },
] as const;

const PRIMARY_ITEMS = [
  { icon: "groups", label: "みんなの居場所", path: "/(tabs)/nearby" },
  { icon: "groups", label: "訪問申告", path: "/visit" },
  { icon: "traffic", label: "道の状況（直近3時間）", path: "/road?from=menu" },
  { icon: "event", label: "会場のいま", path: "/events?from=event_menu" },
  // 忘れ物さがし（app/lost.tsx、2026-12-23）
  { icon: "search", label: "忘れ物さがし", path: "/lost" },
] as const;

export function GlobalMenu({ isVisible, onClose }: GlobalMenuProps) {
  const { user, isAuthenticated, isAuthReadyForUI } = useAuth();
  const openLoginGuide = useLoginGuide();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { isLarge, toggle: toggleTextSize } = useTextScale();
  // ★iOS では透過 Modal が画面いっぱいに出るので、上を時計・ダイナミックアイランドの分だけ空ける
  //   （空けないと閉じるボタンがその下に潜って押せない。2026-11-13 の総点検）。
  const insets = useSafeAreaInsets();
  const nativeShell = isNativeAppShell();

  const handleToggleTextSize = () => {
    handleHaptic();
    toggleTextSize();
  };

  const handleHaptic = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleLogin = () => {
    handleHaptic();
    onClose();
    openLoginGuide();
  };

  // ★iOS では Modal の上に別の Modal を同時に出せない（メニューが開いたままだと
  //   確認モーダルが出ず、ログアウトを押しても何も起きないように見えた。2026-11-13 実機 555）。
  //   iOS はメニューを閉じきってから（onDismiss）確認を出す。
  const pendingLogoutConfirm = useRef(false);

  const handleLogout = () => {
    handleHaptic();
    if (Platform.OS === "ios") {
      pendingLogoutConfirm.current = true;
      onClose();
      return;
    }
    setShowLogoutModal(true);
  };

  const handleMenuDismiss = () => {
    if (!pendingLogoutConfirm.current) return;
    pendingLogoutConfirm.current = false;
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    setShowLogoutModal(false);
    onClose();
    navigate.toLogout();
  };

  const handleLinkPress = () => {
    handleHaptic();
    onClose();
  };

  const menuItems = PRIMARY_ITEMS;
  const seasonYear = yearReviewSeasonYear();

  const renderMenuLink = (item: { icon: string; label: string; path: string }, key: string) => (
    <Link key={key} href={item.path as any} asChild>
      <Pressable
        onPress={handleLinkPress}
        style={({ pressed }) => ({ borderRadius: 12, marginBottom: 4, opacity: pressed ? 0.7 : 1 })}
      >
        {/* ★Link asChild はネイティブで Pressable の関数 style を落とす（横並びが縦に崩れた。
            2026-12-29 moto g64y）。横並び・余白は中の View に持たせる。 */}
        <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 12 }}>
          <MaterialIcons name={item.icon as any} size={24} color={palette.kimitoBlue} style={{ marginRight: 16 }} />
          <Text style={{ color: color.textPrimary, fontSize: 16 }}>{item.label}</Text>
        </View>
      </Pressable>
    </Link>
  );

  return (
    <>
      <Modal visible={isVisible} transparent animationType="fade" onRequestClose={onClose} onDismiss={handleMenuDismiss}>
        <Pressable
          style={{ flex: 1, backgroundColor: palette.black + "99" }}
          onPress={onClose}
        >
          <Pressable
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              width: 280,
              height: "100%",
              paddingTop: Platform.OS === "web" ? 0 : insets.top,
              paddingBottom: Platform.OS === "web" ? 0 : insets.bottom,
              backgroundColor: color.surface,
              shadowColor: palette.black,
              shadowOffset: { width: -2, height: 0 },
              shadowOpacity: 0.3,
              shadowRadius: 10,
              elevation: 10,
            }}
            onPress={(e) => e.stopPropagation()}
          >
            <ScrollView style={{ flex: 1 }}>
              {/* ヘッダー */}
              <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: color.borderAlt }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={{ color: color.textPrimary, fontSize: 13, fontWeight: "bold" }}>メニュー（すれ違ひ通信 v{APP_VERSION}）</Text>
                  <Pressable
                    onPress={onClose}
                    style={({ pressed }) => [{
                      width: 32, height: 32, borderRadius: 16,
                      backgroundColor: color.borderAlt,
                      alignItems: "center", justifyContent: "center",
                    }, pressed && { opacity: 0.7 }]}
                  >
                    <MaterialIcons name="close" size={20} color={color.textSecondary} />
                  </Pressable>
                </View>
              </View>

              {/* ユーザー情報 */}
              <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: color.borderAlt }}>
                {!isAuthReadyForUI ? (
                  <Text style={{ color: color.textMuted, fontSize: 14 }}>読み込み中...</Text>
                ) : isAuthenticated && user ? (
                  <UserAccountChip user={user} />
                ) : (
                  <Pressable
                    onPress={handleLogin}
                    style={({ pressed }) => [{
                      flexDirection: "row", alignItems: "center", justifyContent: "center",
                      // kimito.link 本体と同じ紺（2026-11-13）
                      backgroundColor: palette.kimitoBlue,
                      paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24,
                    }, pressed && { opacity: 0.85 }]}
                  >
                    <MaterialIcons name="login" size={20} color={palette.white} style={{ marginRight: 8 }} />
                    <Text style={{ color: palette.white, fontSize: 16, fontWeight: "700" }}>
                      {/* ネイティブでは X を名指ししない（Apple でも入れる。Guideline 4.8） */}
                      {nativeShell ? "ログイン" : "Xでログイン"}
                    </Text>
                  </Pressable>
                )}
              </View>

              {/* かんたん表示（文字を大きくする）。PCやスマホに不慣れな人向け。 */}
              <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
                <Pressable
                  onPress={handleToggleTextSize}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: isLarge }}
                  style={({ pressed }) => [{
                    flexDirection: "row", alignItems: "center",
                    minHeight: 52, paddingHorizontal: 14, borderRadius: 12,
                    borderWidth: 2,
                    borderColor: isLarge ? palette.kimitoOrange : color.borderAlt,
                    backgroundColor: isLarge ? palette.kimitoOrange + "1A" : color.surfaceAlt,
                  }, pressed && { opacity: 0.7 }]}
                >
                  <MaterialIcons
                    name="format-size"
                    size={24}
                    color={isLarge ? palette.kimitoOrange : palette.kimitoBlue}
                    style={{ marginRight: 14 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: color.textPrimary, fontSize: 16, fontWeight: "700" }}>
                      {isLarge ? "文字を元に戻す" : "文字を大きくする"}
                    </Text>
                    <Text style={{ color: color.textMuted, fontSize: 12, marginTop: 2 }}>
                      読みやすい大きさに切り替えます
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 44, height: 26, borderRadius: 13, padding: 3,
                      backgroundColor: isLarge ? palette.kimitoOrange : color.border,
                      alignItems: isLarge ? "flex-end" : "flex-start",
                    }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: palette.white }} />
                  </View>
                </Pressable>
              </View>

              {/* メニュー項目 */}
              <View style={{ padding: 12 }}>
                {menuItems.map((item) => renderMenuLink(item, item.path))}

                {/* 年末（12/1〜1/15）だけ「〇〇年の足あと」。年を渡すため Link ではなく navigate */}
                {seasonYear !== null ? (
                  <Pressable
                    onPress={() => {
                      handleLinkPress();
                      navigate.toReview("season_menu", seasonYear);
                    }}
                    testID="global-menu-year-review"
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      paddingVertical: 14,
                      paddingHorizontal: 12,
                      borderRadius: 12,
                      marginBottom: 4,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <MaterialIcons name="auto-graph" size={24} color={palette.kimitoOrange} style={{ marginRight: 16 }} />
                    <Text style={{ color: color.textPrimary, fontSize: 16 }}>{seasonYear}年の足あと</Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => {
                    handleHaptic();
                    setShortcutsOpen(!shortcutsOpen);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingVertical: 14,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    marginBottom: 4,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <MaterialIcons name="apps" size={24} color={palette.kimitoBlue} style={{ marginRight: 16 }} />
                    <Text style={{ color: color.textPrimary, fontSize: 16 }}>タブショートカット</Text>
                  </View>
                  <MaterialIcons
                    name={shortcutsOpen ? "expand-less" : "expand-more"}
                    size={20}
                    color={color.textMuted}
                  />
                </Pressable>

                {shortcutsOpen
                  ? TAB_SHORTCUTS.map((item) => renderMenuLink(item, `tab-${item.path}`))
                  : null}
              </View>

              {/* ログアウトボタン */}
              {isAuthenticated && (
                <View style={{ padding: 12, borderTopWidth: 1, borderTopColor: color.borderAlt, marginTop: 12 }}>
                  <Pressable
                    onPress={handleLogout}
                    style={({ pressed }) => [{
                      flexDirection: "row", alignItems: "center", justifyContent: "center",
                      paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12,
                      backgroundColor: palette.red500 + "1A",
                    }, pressed && { opacity: 0.7 }]}
                  >
                    <MaterialIcons name="logout" size={20} color={color.danger} style={{ marginRight: 8 }} />
                    <Text style={{ color: color.danger, fontSize: 16, fontWeight: "600" }}>ログアウト</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <LogoutConfirmModal
        visible={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={confirmLogout}
      />

    </>
  );
}

export function HamburgerButton({ onPress, size = 24, buttonColor = palette.kimitoBlue }: { onPress: () => void; size?: number; buttonColor?: string }) {
  const handlePress = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [{
        width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22,
      }, pressed && { opacity: 0.7 }]}
    >
      <MaterialIcons name="menu" size={size} color={buttonColor} />
    </Pressable>
  );
}
