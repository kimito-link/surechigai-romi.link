/**
 * /oauth-native-callback — アプリの X・Apple・kimito.link ログインから戻ってくる画面（surechigai://oauth-native-callback）。
 *
 * ★なぜ要るか（2026-12-29 Android 1.0.6 の実機の記録）:
 *   Android では、認可のあとの戻りがアプリの画面の振り分けにも届く。この画面が無かったので
 *   「見つかりません（404）」が一瞬出ていた。さらに、認可の画面を開いている間に Android がアプリを終了させると、
 *   起動しなおしたアプリはここに着き、待っていたログインの手続きは消えていた（何の案内も無く未ログインのトップへ）。
 *
 * ふつうの戻り（アプリが生きている）: 待っているログインの手続きが続きをするので、ここは待つだけ。
 *   ログインできれば /sign-in の画面が元の画面へ移す。手続きが戻りを受け損ねた（Android で戻りより先に
 *   「閉じた」と判定される）ときは、起動しなおしと同じ照合をして続ける。
 * 起動しなおしのあと: ログインを始めた印と Clerk の sign-in を照合してから続ける
 *   （clerk-auth-bridge の completeNativeOAuthCallback）。続けられないときは、ここで「もう一度」の案内を出す。
 * iOS は認可の画面（ASWebAuthenticationSession）が戻りを受け取るので、ふつうはここに来ない。来ても同じ扱い。
 * Web では使わない（トップへ移す）。
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import {
  isNativeLoginInFlight,
  subscribeNativeLoginInFlight,
} from "@/lib/auth/native-oauth-callback";
import { navigateReplace } from "@/lib/navigation/app-routes";

/** ログインできたのに /sign-in の画面が移さなかったとき（/sign-in 以外から始めたなど）、ここからトップへ移すまでの待ち。 */
const SIGNED_IN_FALLBACK_MS = 1200;

export default function NativeOAuthCallbackScreen() {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const auth = useAuth();
  const [view, setView] = useState<"working" | "retry">("working");
  const [inFlight, setInFlight] = useState(isNativeLoginInFlight);
  const handled = useRef(false);
  // 続きの処理そのものが「ログイン中」の印を立てるので、inFlight の変化で効果が作り直されても
  // 結果を捨てないよう、画面が残っているかは別に持つ（エミュレータで「仕上げています…」のまま止まった）
  const mountedRef = useRef(true);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => subscribeNativeLoginInFlight(() => setInFlight(isNativeLoginInFlight())), []);
  useEffect(
    () => () => {
      mountedRef.current = false;
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (Platform.OS === "web") {
      navigateReplace.toHomeRoot();
      return;
    }
    if (!auth.isAuthReady || handled.current) return;

    // ふつうの戻り: この起動のなかのログインが終わるのを待つ
    if (inFlight) return;

    const complete = auth.completeNativeOAuthCallback;
    if (!complete) {
      setView("retry");
      return;
    }
    handled.current = true;
    void complete(params).then((outcome) => {
      if (!mountedRef.current) return;
      if (outcome === "signed-in") {
        // /sign-in の画面が元の画面へ移すのを少し待ち、残っていればトップへ
        fallbackTimer.current = setTimeout(() => navigateReplace.toHomeRoot(), SIGNED_IN_FALLBACK_MS);
        return;
      }
      if (outcome === "not-ready" || outcome === "wait") {
        handled.current = false;
        return;
      }
      setView("retry");
    });
    // params は戻りのたびに作り直されるので、中身が同じなら呼び直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isAuthReady, auth.completeNativeOAuthCallback, inFlight]);

  if (view === "retry") {
    return (
      <ScreenContainer containerClassName="bg-background">
        <View className="flex-1 items-center justify-center p-6">
          <Text className="text-xl font-bold text-foreground mb-2 text-center">
            ログインが途中で止まりました
          </Text>
          <Text className="text-base text-muted text-center mb-8 px-2">
            認可の画面を開いている間に、アプリが一度閉じられたようです。{"\n"}
            お手数ですが、もう一度ログインしてください。
          </Text>
          <View className="w-full max-w-sm gap-3">
            <Button
              onPress={() => navigateReplace.withUrl("/sign-in")}
              variant="primary"
              icon="login"
              fullWidth
            >
              もう一度ログインする
            </Button>
            <Button
              onPress={() => navigateReplace.toHomeRoot()}
              variant="secondary"
              icon="home"
              fullWidth
            >
              トップに戻る
            </Button>
          </View>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer containerClassName="bg-background">
      <View className="flex-1 items-center justify-center p-6 gap-4">
        <ActivityIndicator size="large" />
        <Text className="text-base text-foreground text-center">ログインを仕上げています…</Text>
      </View>
    </ScreenContainer>
  );
}
