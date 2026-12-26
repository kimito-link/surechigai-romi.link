/**
 * Native フォールバック: Clerk の Web コンポーネント `<SignIn />` は RN ネイティブで
 * 描画できないため、プログラム的 OAuth（startOAuthFlow 経由の login()）を呼ぶ。
 * Web では同名の clerk-sign-in.web.tsx が解決される。
 *
 * Apple ボタンは App Store Guideline 4.8（サードパーティのソーシャルログインを
 * 提供するなら同等の選択肢も出す）への対応。Clerk 側で oauth_apple は有効化済みで、
 * Web の <SignIn /> は既に Apple/Google/X の3ボタンを描画している（2026-07-31 確認）。
 * ネイティブはこの画面が自前実装なので、ここに明示的に置く必要がある。
 *
 * ★このファイルに新しい import を足さないこと。
 * 2026-07-31、ここに lib/auth-providers の import を足したところ Metro のチャンク分割が
 * 変わり、本番の /sign-in が「useUser can only be used within the <ClerkProvider />」で
 * 壊れた（ClerkRootProvider は app/_layout.tsx で動的 import される設計のため、
 * 解決タイミングがずれると Provider の外で useUser が走る）。
 * Apple ボタンの出し分けが必要になったら、props で受けて呼び出し側で判定すること。
 *
 * kimito のシート案内（kimito-auth-sheet-notice）だけは足してよい。
 * react / react-native / 依存のない palette と結果型だけで、auth-providers も Clerk も引かない。
 * 案内のボタンをこのファイルに書くと、3 ボタン 168px のソース契約（Pressable が 3 つ）が壊れる。
 */

import { Pressable, Text, View } from "react-native";
import { useAuth } from "@/hooks/use-auth";
import {
  KimitoAuthSheetNotice,
  useKimitoSheetNotice,
} from "@/components/auth/kimito-auth-sheet-notice";

export function ClerkSignIn(_props: { redirectUrl: string }) {
  const { login } = useAuth();
  const { notice, settle, dismiss } = useKimitoSheetNotice();
  const onX = () => {
    void login(undefined, false, "x")?.then(settle("x"));
  };
  const onApple = () => {
    void login(undefined, false, "apple")?.then(settle("apple"));
  };
  const onKimito = () => {
    void login(undefined, false, "kimito")?.then(settle("kimito"));
  };

  return (
    <View style={{ gap: 12, width: "100%" }}>
      <Pressable
        onPress={onX}
        accessibilityRole="button"
        style={{
          backgroundColor: "#0f1419",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ color: "#ffffff", fontSize: 17, fontWeight: "700" }}>
          X（旧 Twitter）で続ける
        </Text>
      </Pressable>

      <Pressable
        onPress={onApple}
        accessibilityRole="button"
        style={{
          backgroundColor: "#000000",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ color: "#ffffff", fontSize: 17, fontWeight: "700" }}>
          Apple で続ける
        </Text>
      </Pressable>

      {/* kimito.link は X/Apple の代わりではない。既存の共通アカウントへ、
          認証セッション（戻れるシート）で入る入口。色はブランドの紺。 */}
      <Pressable
        onPress={onKimito}
        accessibilityRole="button"
        accessibilityLabel="kimito.link で続ける"
        style={{
          backgroundColor: "#00427B",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "700" }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          kimito.link で続ける
        </Text>
      </Pressable>
      <KimitoAuthSheetNotice
        notice={notice}
        onKimito={onKimito}
        onX={onX}
        onApple={onApple}
        onClose={dismiss}
      />
    </View>
  );
}
