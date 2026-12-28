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
 * ★このファイルに Web のチャンクを動かす import を足さないこと。
 * 2026-07-31、ここに lib/auth-providers の import を足したところ Metro のチャンク分割が
 * 変わり、本番の /sign-in が「useUser can only be used within the <ClerkProvider />」で
 * 壊れた（ClerkRootProvider は app/_layout.tsx で動的 import される設計のため、
 * 解決タイミングがずれると Provider の外で useUser が走る）。
 * Web は clerk-sign-in.web.tsx が解決されるので、ネイティブ専用の import（useState や
 * 同ディレクトリの案内パネル）は Web のチャンク分割に影響しない。
 *
 * ★2026-12-26: 認可シートを閉じた・失敗したときは画面内の案内を出す（Alert では行き止まり）。
 *   もう一度・ほかの方法・デモは既存の login() / onOpenDemo だけを呼ぶ。
 */

import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useAuth } from "@/hooks/use-auth";
import {
  LoginRecoverPanel,
  type LoginMethod,
  type LoginNotice,
} from "@/components/organisms/login-recover-panel";

export function ClerkSignIn({
  onOpenDemo,
}: {
  redirectUrl: string;
  /** 審査用デモの入口を開く（app/sign-in.tsx 側のフォーム）。無いときは案内に出さない。 */
  onOpenDemo?: () => void;
}) {
  const { login } = useAuth();
  const [busy, setBusy] = useState<LoginMethod | null>(null);
  const [notice, setNotice] = useState<LoginNotice | null>(null);

  const start = async (provider: LoginMethod) => {
    if (busy) return;
    setNotice(null);
    setBusy(provider);
    try {
      const outcome = await login(undefined, false, provider);
      if (outcome === "cancelled") {
        setNotice({ kind: "cancelled", method: provider });
      } else if (outcome === "not-ready" || outcome === "error") {
        setNotice({ kind: "failed", method: provider });
      }
      // signed-in / redirected は画面遷移側（sign-in.tsx の userKey 監視）に任せる
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 12, width: "100%" }}>
      {/* 案内はボタンの上に出す（2026-12-28 moto 1.0.6: 下に出すと「もう一度」「閉じる」が画面の下で切れ、
          ずらさないと押せなかった）。戻った直後に必ず目に入る位置。 */}
      {notice ? (
        <LoginRecoverPanel
          notice={notice}
          onStart={(provider) => void start(provider)}
          onOpenDemo={
            onOpenDemo
              ? () => {
                  setNotice(null);
                  onOpenDemo();
                }
              : undefined
          }
          onClose={() => setNotice(null)}
        />
      ) : null}
      <Pressable
        onPress={() => void start("x")}
        disabled={busy !== null}
        accessibilityRole="button"
        accessibilityLabel="X（旧 Twitter）で続ける"
        style={{
          backgroundColor: "#0f1419",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          opacity: busy !== null && busy !== "x" ? 0.6 : 1,
        }}
      >
        {busy === "x" ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={{ color: "#ffffff", fontSize: 17, fontWeight: "700" }}>
            X（旧 Twitter）で続ける
          </Text>
        )}
      </Pressable>

      <Pressable
        onPress={() => void start("apple")}
        disabled={busy !== null}
        accessibilityRole="button"
        accessibilityLabel="Apple で続ける"
        style={{
          backgroundColor: "#000000",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          opacity: busy !== null && busy !== "apple" ? 0.6 : 1,
        }}
      >
        {busy === "apple" ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={{ color: "#ffffff", fontSize: 17, fontWeight: "700" }}>
            Apple で続ける
          </Text>
        )}
      </Pressable>

      {/* kimito.link は X/Apple の代わりではない。既存の共通アカウントへ、
          認証セッション（戻れるシート）で入る入口。色はブランドの紺。 */}
      <Pressable
        onPress={() => void start("kimito")}
        disabled={busy !== null}
        accessibilityRole="button"
        accessibilityLabel="kimito.link で続ける"
        style={{
          backgroundColor: "#00427B",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          opacity: busy !== null && busy !== "kimito" ? 0.6 : 1,
        }}
      >
        {busy === "kimito" ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text
            style={{ color: "#ffffff", fontSize: 16, fontWeight: "700" }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            kimito.link で続ける
          </Text>
        )}
      </Pressable>

    </View>
  );
}
