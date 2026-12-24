import { usePathname } from "expo-router";
import { View, Text, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { loginCtaNote } from "@/lib/native-app-shell";
import { KimitoLoginCta } from "@/components/molecules/kimito-login-cta";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { useAuth } from "@/hooks/use-auth";
import { buildSignInAutoXHref } from "@/lib/clerk-route";
import { color, palette } from "@/theme/tokens";

type InlineLoginPromptBenefit = {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
};

type InlineLoginPromptProps = {
  headline: string;
  returnTo?: string;
  benefits?: InlineLoginPromptBenefit[];
};

const DEFAULT_BENEFITS: InlineLoginPromptBenefit[] = [
  { icon: "place", label: "足あと" },
  { icon: "groups", label: "すれ違い" },
  { icon: "ios-share", label: "X連携" },
];

function normalizeReturnTo(pathname: string | null): string {
  if (!pathname || pathname === "/auth/kimito-link") return "/";
  if (pathname.startsWith("/(tabs)/")) return pathname.replace("/(tabs)", "");
  if (pathname === "/(tabs)") return "/";
  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

export function InlineLoginPrompt({
  headline,
  returnTo,
  benefits = DEFAULT_BENEFITS,
}: InlineLoginPromptProps) {
  const pathname = usePathname();
  const openLoginGuide = useLoginGuide();
  const resolvedReturnTo = returnTo ?? normalizeReturnTo(pathname);
  const { isAuthenticated, isAuthReadyForUI } = useAuth();

  // ★2026-12-23: ログイン済みの人に「はじめる」を出すと、押した先が「別のアカウントを追加」の
  //   ログイン画面になり混乱させた（iOS 実機）。呼び出し側が出し分けを忘れても、ここで消す。
  if (isAuthenticated) return null;
  // ログインの確認が終わるまでは出さない（ログイン済みの人に一瞬「はじめる」を見せない。2026-12-24 別 AI レビュー）。
  // 未ログインの軽いシェルは最初から確認済み扱い、Clerk のシェルも最長 1 秒で確認済みになる。
  if (!isAuthReadyForUI) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.headline}>{headline}</Text>
      <View style={styles.benefits}>
        {benefits.slice(0, 3).map((benefit) => (
          <View key={benefit.label} style={styles.benefit}>
            <MaterialIcons
              name={benefit.icon}
              size={18}
              color={palette.kimitoBlue}
            />
            <Text style={styles.benefitText} numberOfLines={1}>
              {benefit.label}
            </Text>
          </View>
        ))}
      </View>
      <KimitoLoginCta
        signInHref={buildSignInAutoXHref(resolvedReturnTo)}
        onPress={() => openLoginGuide({ returnTo: resolvedReturnTo })}
      />
      <Text style={styles.note}>{loginCtaNote()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    // PC 幅で「1タップではじめる」が横いっぱい（約1250px）に伸びないようにする（2026-12-24 点検）
    maxWidth: 560,
    alignSelf: "center",
    gap: 12,
    paddingVertical: 14,
  },
  headline: {
    color: color.textPrimary,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  benefits: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  benefit: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 4,
  },
  benefitText: {
    color: color.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  note: {
    color: color.textHint,
    fontSize: 12,
    textAlign: "center",
  },
});
