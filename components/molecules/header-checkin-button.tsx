/**
 * ヘッダーのチェックインボタン（2026-12-24 りんくさん「どの場所でもチェックインがしやすいように、
 * ファーストビューとかわかりやすい場所に置くと言うのもなってない」）。
 *
 * - 1.0.4（#245）の右下の浮きボタンは、中身（地図・数字・カード）に重なり、画面ごとに
 *   上の帯のボタンも有ったり無かったりした。浮きボタンをやめ、全画面で同じ場所
 *   ＝ヘッダーのアカウント欄の右に置く。スクロールしても動かない場所なので、どの画面でも最初から見える。
 * - 見た目と押したときの動きは CheckinCtaButton をそのまま使う（押すと現在地タブでそのまま測位）。
 * - ログイン中だけ。現在地タブでは画面の大きなボタンがあるので出さない。
 */
import { useWindowDimensions } from "@/hooks/use-window-dimensions";
import { StyleSheet } from "react-native";
import { usePathname } from "expo-router";
import { CheckinCtaButton } from "@/components/molecules/checkin-cta-button";

/** 現在地タブ（およびその配下）では出さない */
export function shouldShowHeaderCheckin(pathname: string): boolean {
  return !(pathname === "/checkin" || pathname.startsWith("/checkin/"));
}

export function HeaderCheckinButton({ visible }: { visible: boolean }) {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  if (!visible || !shouldShowHeaderCheckin(pathname)) return null;
  const tight = width < 360;
  return (
    <CheckinCtaButton
      label="チェックイン"
      compact
      autoStart
      testID="header-checkin"
      style={[styles.button, tight && styles.buttonTight]}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    flexShrink: 0,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonTight: {
    paddingHorizontal: 10,
  },
});
