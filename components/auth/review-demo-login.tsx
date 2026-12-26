/**
 * App Review 用「デモアカウントでログイン」（ネイティブのログイン画面の一番下）。
 *
 * 背景: 2026-12-10 build 575 却下（Guideline 2.1(a)）。審査員は X / Apple のアカウントを
 * 持たないので、App Store Connect に書いた ID とパスワードでここから入る。
 * 照合はサーバー（server/review-demo-login.ts）。ログイン後の中身は
 * modules/encounter/db/review-demo-data.ts が用意する。
 *
 * ★clerk-sign-in.tsx には入れない。あちらは「3 ボタン 168px」をちらつき対策のテストで
 *   固定していて、import も増やせない（ファイル冒頭の注意書き）。app/sign-in.tsx から並べる。
 * ★普段の利用者には小さな下線の文字だけ見える。押すまで入力欄は出さない。
 */

import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useAuth } from "@/hooks/use-auth";

const demoInputStyle = {
  borderWidth: 1,
  borderColor: "#CFD9DE",
  borderRadius: 8,
  minHeight: 44,
  paddingHorizontal: 12,
  fontSize: 16,
  color: "#0F1419",
  backgroundColor: "#FFFFFF",
} as const;

export function ReviewDemoLogin({
  openRequest = 0,
}: {
  /** 立て直し案内から開くとき、親が増やすカウンタ（中身は見ない。変化で開く）。 */
  openRequest?: number;
}) {
  const { loginWithReviewDemo } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (openRequest > 0) setOpen(true);
  }, [openRequest]);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loginWithReviewDemo) return null;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await loginWithReviewDemo(loginId, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="デモアカウントでログイン（Demo account sign-in）"
        style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#536471", fontSize: 14, textDecorationLine: "underline" }}>
          デモアカウントでログイン（Demo account）
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 8, width: "100%" }}>
      <Text style={{ color: "#536471", fontSize: 13 }}>
        審査用のIDとパスワード（App Review user name and password）
      </Text>
      <TextInput
        value={loginId}
        onChangeText={setLoginId}
        placeholder="ID（User name）"
        placeholderTextColor="#8B98A5"
        // 審査用 ID は ASCII（surechigai.review など）。日本語キーボードだと仮名になるため、
        // latin/ASCII 入力に寄せる（仕組み自体は変えない）。
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardType={Platform.OS === "ios" ? "ascii-capable" : "email-address"}
        autoComplete="username"
        textContentType="username"
        accessibilityLabel="ID（User name）"
        style={demoInputStyle}
        {...(Platform.OS === "web" ? ({ inputMode: "email", lang: "en" } as object) : null)}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="パスワード（Password）"
        placeholderTextColor="#8B98A5"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        secureTextEntry
        keyboardType={Platform.OS === "ios" ? "ascii-capable" : "default"}
        autoComplete="password"
        textContentType="password"
        accessibilityLabel="パスワード（Password）"
        returnKeyType="go"
        onSubmitEditing={submit}
        style={demoInputStyle}
      />
      {error ? (
        <Text style={{ color: "#B42318", fontSize: 13 }} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Pressable
        onPress={submit}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="デモアカウントでログイン（Sign in）"
        style={{
          backgroundColor: "#00427B",
          borderRadius: 8,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          opacity: busy ? 0.8 : 1,
        }}
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "700" }}>
            ログイン（Sign in）
          </Text>
        )}
      </Pressable>
    </View>
  );
}
