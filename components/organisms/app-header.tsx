/**
 * アプリヘッダー
 * 君斗りんくのすれ違ひ通信: 親ブランド kimito.link と同じ見た目のヘッダー。
 * - 薄青(#E2EDF7)地 + ネイビー(#00427B)の下線
 * - 左: ゆっくりりんくアイコン + アプリ名（ネイビー文字）
 * - 右: ログイン状態ピル（白・丸み・アバター + 名前 + @ID）/ ログインボタン + メニュー
 * 出典: kimitolink-linktree/components/Header.tsx, HeaderCurrentAccount.tsx
 */
import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { useState } from "react";
import { color, palette, touchTarget, APP_HEADER_CHROME_HEIGHT, APP_HEADER_CHROME_HEIGHT_COMPACT, APP_HEADER_CHROME_HEIGHT_FULL, HEADER_FOCUSED_WIDE_BREAKPOINT } from "@/theme/tokens";
import { FollowersChip } from "@/components/molecules/followers-chip";
import { View, Text, Pressable, Platform, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { normalizeTwitterAvatarUrl } from "@/lib/profile-image";
import MaterialIcons from "@/lib/icons/material-icons";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { LazyGlobalMenu } from "@/lib/lazy-heavy-components";
import { HeaderCheckinButton } from "@/components/molecules/header-checkin-button";
import { HeaderUpdateTodo, useHasPendingStoreUpdate } from "@/components/molecules/header-update-todo";
import { HeaderUserButton } from "@/components/organisms/header-user-button";
import { HeaderKimitoDashboardLink } from "@/components/organisms/header-kimito-dashboard-link";
import { BrandTagline } from "@/components/molecules/brand-tagline";
import { BrandHomeLink, BrandHomeTaglineLink } from "@/components/brand/brand-home-link";
import { navigate } from "@/lib/navigation";
import * as Haptics from "expo-haptics";
import { useWebSideNavActive, WEB_SIDE_NAV_WIDTH } from "@/components/organisms/web-side-nav";
import { LivePresenceBadge } from "@/components/organisms/live-presence-badge";

// kimito ブランドの不透明度付きライン色
const BLUE_BORDER = "#00427B40"; // kimitoBlue 25%
const BLUE_PILL_BORDER = "#00427B33"; // kimitoBlue 20%

export type AppHeaderProps = {
  title?: string;
  subtitle?: string;
  showCharacters?: boolean;
  showLogo?: boolean;
  isDesktop?: boolean;
  leftElement?: React.ReactNode;
  rightElement?: React.ReactNode;
  showLoginStatus?: boolean;
  showMenu?: boolean;
  showLoginButton?: boolean;
  /** ブランドコピー「現在地でつながる、すれ違ひ通信」を表示（既定 true）。ヒーローで強調済みの画面は false */
  showTagline?: boolean;
  /** full=従来の多段 / compact=タブ画面 / focused=ポスト（1本の見出しに機能を畳む） */
  variant?: "full" | "compact" | "focused";
  /** ヘッダー直下のコンテキスト行（固定ヘッダー内） */
  contextBar?: React.ReactNode;
};

/** 固定ヘッダー分の paddingTop（tagline 込みの目安） */
export {
  APP_HEADER_CHROME_HEIGHT,
  APP_HEADER_CHROME_HEIGHT_COMPACT,
  APP_HEADER_CHROME_HEIGHT_FULL,
};

const triggerHaptic = () => {
  if (Platform.OS !== "web") {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
};

// Web では fixed 固定ヘッダー（全ページ共通・ハンバーガーメニュー常時表示）
function useWebHeaderStyle() {
  const sideNav = useWebSideNavActive();
  if (Platform.OS !== "web") return null;
  return {
    position: "fixed",
    top: 0,
    left: sideNav ? WEB_SIDE_NAV_WIDTH : 0,
    right: 0,
    zIndex: 100,
  } as unknown as object;
}

export function AppHeader({
  title,
  subtitle,
  isDesktop = false,
  leftElement,
  rightElement,
  showLoginStatus = true,
  showMenu = true,
  showLoginButton = false,
  showTagline = true,
  variant = "full",
  contextBar,
}: AppHeaderProps) {
  const { user, isAuthReadyForUI } = useAuth();
  const openLoginGuide = useLoginGuide();
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const { width: windowWidth } = useWindowDimensions();
  const accountMaxWidth = windowWidth < 400 ? 168 : windowWidth < 520 ? 220 : 260;
  const isNarrow = windowWidth < 480;
  // 480px 未満（402〜414px の iPhone・Pixel を含む）では「kimito.link マイページ」＋ベル＋メニューで題名が押し出される。
  // 更新の「やること」があるあいだだけ、マイページの札をゆずる（更新すれば戻る）。
  const hasPendingUpdate = useHasPendingStoreUpdate();
  const yieldDashboardToTodo = hasPendingUpdate && isNarrow;
  const isCompactAccount = windowWidth < 520;
  // 更新の「やること」があるあいだは、ベルのぶん 400px 未満でもログインを記号だけにする
  const isLoginGlyphOnly = windowWidth < 360 || (hasPendingUpdate && windowWidth < 400);
  const webChromeStyle = useWebHeaderStyle();


  const goMypage = () => {
    triggerHaptic();
    navigate.toMypageTab();
  };

  // Web は /sign-in への location 遷移が即座に使えるため、isAuthReadyForUI 解決待ちで
  // ヘッダーのログインボタンを後からポップインさせない（ちらつき防止）。
  const showLoginButtonStable =
    showLoginButton && !user && (Platform.OS === "web" || isAuthReadyForUI);
  // ログイン済みアカウントは全画面で常に同じピルを出す（Clerk ロード待ちで空白にしない）
  const showLoginStatusStable = Boolean(showLoginStatus && isAuthReadyForUI && user);

  const handleMenuPress = () => {
    triggerHaptic();
    setMenuMounted(true);
    setMenuVisible(true);
  };

  const isCompactHeader = variant === "compact";
  const isFocusedHeader = variant === "focused";
  const isFocusedWide = isFocusedHeader && windowWidth >= HEADER_FOCUSED_WIDE_BREAKPOINT;
  const showTaglineRow = showTagline && !isCompactHeader && !isFocusedHeader;
  const displayTitle = title || "君斗りんくのすれ違ひ通信";

  const menuButton = showMenu ? (
    <Pressable
      onPress={handleMenuPress}
      accessibilityRole="button"
      accessibilityLabel="メニューを開く"
      style={({ pressed }) => [
        styles.menuButton,
        pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] },
      ]}
    >
      <MaterialIcons name="menu" size={24} color={palette.kimitoBlue} />
    </Pressable>
  ) : null;

  const focusedAccount = showLoginStatusStable && user ? (
    <Pressable
      onPress={goMypage}
      accessibilityRole="button"
      accessibilityLabel={`マイページを開く ${user.name || user.username || "ゲスト"}${user.username ? ` @${user.username}` : ""}`}
      style={({ pressed }) => [
        styles.focusAccount,
        isFocusedWide && styles.focusAccountWide,
        pressed && styles.accountPillPressed,
      ]}
    >
      {user.profileImage ? (
        <Image source={{ uri: normalizeTwitterAvatarUrl(user.profileImage) ?? user.profileImage }} style={styles.focusAvatar} contentFit="cover" />
      ) : (
        <View style={[styles.focusAvatar, styles.avatarFallback]}>
          <MaterialIcons name="person" size={18} color={palette.kimitoNavInactive} />
        </View>
      )}
      <View style={styles.focusAccountText}>
        <Text style={styles.focusAccountName} numberOfLines={1}>
          {user.name || user.username || "ゲスト"}
        </Text>
        <Text style={styles.focusAccountId} numberOfLines={1}>
          {user.username ? `@${user.username}` : user.twitterId ? user.twitterId : "ログイン中"}
        </Text>
      </View>
    </Pressable>
  ) : null;

  if (isFocusedHeader) {
    return (
      <>
        <View style={[styles.shell, styles.shellFocused, webChromeStyle]}>
          <View style={styles.topRow}>
            <View style={[styles.brandBlock, styles.brandBlockNarrow]}>
              {leftElement ?? null}
              <BrandHomeLink
                title={displayTitle}
                isDesktop={isDesktop || isFocusedWide}
                isNarrow={windowWidth < 480}
                hideWordmark
                singleLine
              />
            </View>
            <View style={styles.actionRow}>
              {isFocusedWide ? (
                <>
                  <HeaderCheckinButton visible={showLoginStatusStable} />
                  {focusedAccount}
                  <HeaderKimitoDashboardLink />
                  <HeaderUserButton />
                </>
              ) : (
                <HeaderUserButton />
              )}
              <HeaderUpdateTodo compact={windowWidth < 480} />
              {menuButton}
            </View>
          </View>

          <View style={styles.focusMetaRow}>
            <View style={styles.focusTagline}>
              <BrandHomeTaglineLink>
                <BrandTagline compact align="left" />
              </BrandHomeTaglineLink>
            </View>
            {showLoginStatusStable ? (
              <LivePresenceBadge enabled={isAuthReadyForUI && !!user} />
            ) : null}
            {/* 狭い画面: アカウント欄の右をチェックインに譲り、kimito.link への導線はこの段へ */}
            {!isFocusedWide ? <HeaderKimitoDashboardLink /> : null}
          </View>

          {!isFocusedWide && focusedAccount ? (
            <View style={styles.focusUtilityRow}>
              {focusedAccount}
              <HeaderCheckinButton visible={showLoginStatusStable} />
            </View>
          ) : null}

          {contextBar}
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {menuMounted && showMenu ? (
          <LazyGlobalMenu isVisible={menuVisible} onClose={() => setMenuVisible(false)} />
        ) : null}
      </>
    );
  }

  return (
    <>
      <View style={[styles.shell, webChromeStyle, isCompactHeader && styles.shellCompact]}>
        <View style={[styles.topRow, isNarrow && styles.topRowNarrow]}>
          <View style={[styles.brandBlock, isNarrow && styles.brandBlockNarrow]}>
            {leftElement ?? null}
            <BrandHomeLink
              title={displayTitle}
              isDesktop={isDesktop}
              isNarrow={isNarrow}
              compact={isCompactHeader}
              hideMark={isCompactHeader && isNarrow && leftElement != null}
            />
          </View>

          {/* 右: ログインボタン + メニュー（狭い画面ではアカウントは下段） */}
          <View style={styles.actionRow}>
            {rightElement ?? null}

            {!isNarrow ? <HeaderCheckinButton visible={showLoginStatusStable} /> : null}

            {!isNarrow && showLoginStatusStable && user ? (
              <Pressable
                onPress={goMypage}
                accessibilityRole="button"
                accessibilityLabel="マイページを開く"
                style={({ pressed, hovered }) => [
                  styles.accountPill,
                  { maxWidth: accountMaxWidth },
                  Platform.OS === "web" && (hovered as boolean) && styles.accountPillHover,
                  pressed && styles.accountPillPressed,
                ]}
              >
                {user.profileImage ? (
                  <Image source={{ uri: normalizeTwitterAvatarUrl(user.profileImage) ?? user.profileImage }} style={styles.avatar} contentFit="cover" />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <MaterialIcons name="person" size={20} color={palette.kimitoNavInactive} />
                  </View>
                )}
                <View style={styles.accountText}>
                  <Text style={styles.accountStatus} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    現在このアカウントでログインしています
                  </Text>
                  <Text style={styles.accountName} numberOfLines={1}>
                    {user.name || user.username || "ゲスト"}
                  </Text>
                  <View style={styles.accountMetaRow}>
                    <Text style={styles.accountId} numberOfLines={1}>
                      {user.username ? `@${user.username}` : user.twitterId ? user.twitterId : "ログイン中"}
                    </Text>
                    {typeof user.followersCount === "number" && (
                      <FollowersChip count={user.followersCount} compact />
                    )}
                  </View>
                </View>
              </Pressable>
            ) : showLoginButtonStable ? (
              <Pressable
                onPress={() => openLoginGuide()}
                accessibilityRole="button"
                accessibilityLabel="Xでログイン"
                hitSlop={4}
                style={({ pressed }) => [
                  styles.loginButton,
                  isLoginGlyphOnly && styles.loginButtonGlyphOnly,
                  pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
                ]}
              >
                <Text style={styles.loginGlyph} numberOfLines={1}>𝕏</Text>
                {!isLoginGlyphOnly ? (
                  <Text style={styles.loginButtonText} numberOfLines={1}>ではじめる</Text>
                ) : null}
              </Pressable>
            ) : null}

            {/* Clerk 標準 UserButton（Web のみ・ログイン済みのみ描画）。自前ピルの隣に置き、
                kimito.link と同じアカウント管理/サインアウトのドロップダウンを出す。
                native と未ログイン・ゲストシェルでは null（header-user-button 側でガード）。 */}
            <HeaderUserButton />

            {/* 本家 kimito.link のマイページ（共通アカウントの拠点）への導線。ログイン中だけ描く。
                判定は金型 components/auth/kimito-dashboard-link.tsx、配線は header-kimito-dashboard-link.tsx。 */}
            {!yieldDashboardToTodo ? <HeaderKimitoDashboardLink /> : null}

            {/* ストアに新しい版があるとき（iOS / Android）だけ、赤い印つきの「やること」 */}
            <HeaderUpdateTodo compact={windowWidth < 480} />

            {showMenu && (
              <Pressable
                onPress={handleMenuPress}
                accessibilityRole="button"
                accessibilityLabel="メニューを開く"
                style={({ pressed }) => [
                  styles.menuButton,
                  pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] },
                ]}
              >
                <MaterialIcons name="menu" size={24} color={palette.kimitoBlue} />
              </Pressable>
            )}
          </View>
        </View>

        {isNarrow && showLoginStatusStable && user ? (
          <View style={styles.narrowAccountRow}>
          <Pressable
            onPress={goMypage}
            accessibilityRole="button"
            accessibilityLabel="マイページを開く"
            style={({ pressed, hovered }) => [
              styles.accountPill,
              styles.accountPillNarrow,
              isCompactAccount && styles.accountPillCompact,
              Platform.OS === "web" && (hovered as boolean) && styles.accountPillHover,
              pressed && styles.accountPillPressed,
            ]}
          >
            {user.profileImage ? (
              <Image
                source={{ uri: normalizeTwitterAvatarUrl(user.profileImage) ?? user.profileImage }}
                style={[styles.avatar, isCompactAccount && styles.avatarCompact]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback, isCompactAccount && styles.avatarCompact]}>
                <MaterialIcons name="person" size={18} color={palette.kimitoNavInactive} />
              </View>
            )}
            <View style={styles.accountText}>
              <Text style={[styles.accountName, isCompactAccount && styles.accountNameCompact]} numberOfLines={1}>
                {user.name || user.username || "ゲスト"}
              </Text>
              <Text style={[styles.accountId, isCompactAccount && styles.accountIdCompact]} numberOfLines={1}>
                {user.username ? `@${user.username}` : user.twitterId ? user.twitterId : "ログイン中"}
              </Text>
            </View>
          </Pressable>
          <HeaderCheckinButton visible />
          </View>
        ) : null}

        {showTaglineRow && (
          <View style={styles.taglineRowWrap}>
            <BrandHomeTaglineLink>
              <View style={styles.taglineRow}>
                <BrandTagline compact align="left" />
              </View>
            </BrandHomeTaglineLink>
            {showLoginStatusStable ? (
              <LivePresenceBadge enabled={isAuthReadyForUI && !!user} />
            ) : null}
          </View>
        )}

        {contextBar}

        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>

      {menuMounted && showMenu ? (
        <LazyGlobalMenu isVisible={menuVisible} onClose={() => setMenuVisible(false)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  shell: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: color.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: BLUE_BORDER,
  },
  shellCompact: {
    paddingTop: 10,
    paddingBottom: 8,
  },
  topRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  topRowNarrow: {
    alignItems: "flex-start",
    gap: 8,
  },
  brandBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  brandBlockNarrow: {
    flex: 1,
    alignItems: "flex-start",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  accountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: BLUE_PILL_BORDER,
    borderRadius: 999,
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 5,
    maxWidth: 260,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  accountPillHover: {
    borderColor: palette.kimitoBlue,
    backgroundColor: "#F8FBFF",
  },
  accountPillPressed: {
    opacity: 0.9,
  },
  narrowAccountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  accountPillNarrow: {
    flex: 1,
    minWidth: 0,
    maxWidth: "100%",
    borderRadius: 12,
  },
  accountPillCompact: {
    paddingVertical: 8,
  },
  avatarCompact: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  accountNameCompact: {
    fontSize: 13,
    lineHeight: 16,
  },
  accountIdCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
    flexShrink: 0,
  },
  avatarFallback: {
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  accountText: {
    minWidth: 0,
    flexShrink: 1,
  },
  accountStatus: {
    color: palette.kimitoBlue,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  accountName: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 17,
  },
  accountMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  accountId: {
    color: color.textMuted,
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  loginButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    minHeight: touchTarget.minSize,
    height: touchTarget.minSize,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: palette.kimitoBlue,
    gap: 6,
    ...(Platform.OS === "web" ? ({ whiteSpace: "nowrap" } as object) : null),
  },
  loginButtonGlyphOnly: {
    width: touchTarget.minSize,
    paddingHorizontal: 0,
  },
  loginGlyph: {
    color: palette.white,
    fontSize: 15,
    fontWeight: "900",
  },
  loginButtonText: {
    color: palette.white,
    fontSize: 13,
    fontWeight: "800",
  },
  menuButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: BLUE_PILL_BORDER,
  },
  taglineRow: {
    marginTop: 0,
    lineHeight: 18,
  },
  taglineRowWrap: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  subtitle: {
    color: palette.kimitoInkMuted,
    fontSize: 14,
    marginTop: 6,
  },
  shellFocused: {
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 12,
  },
  focusMetaRow: {
    marginTop: 4,
    minHeight: touchTarget.minSize,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  focusTagline: {
    flex: 1,
    minWidth: 0,
  },
  focusUtilityRow: {
    marginTop: 4,
    minHeight: touchTarget.minSize,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  focusAccount: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minSize,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  focusAccountWide: {
    flex: 0,
    flexShrink: 1,
    maxWidth: 220,
  },
  focusAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
    flexShrink: 0,
  },
  focusAccountText: {
    flex: 1,
    minWidth: 0,
  },
  focusAccountName: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  focusAccountId: {
    color: color.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
});
