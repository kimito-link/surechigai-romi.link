/**
 * /road — 道の状況（直近3時間）の公開ページ。ログインしていなくても見られる（2026-12-22）。
 *
 * 実体は components/road/road-public-screen.tsx。ここでは Head（Web の meta）と tRPC の準備待ちだけ。
 * ★tRPC Provider が無い間に trpc.*.useQuery を呼ぶと落ちるので、useTrpcReady() まで本体をマウントしない
 *   （app/zukan/[prefecture].tsx・app/u/[slug].tsx と同じ）。
 * ★このファイルで Clerk の React フックを import しないこと（app/nearby と同じ理由）。
 */
import { Platform } from "react-native";
import Head from "expo-router/head";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { BrandLoadingScreen } from "@/components/atoms/brand-loading-screen";
import { useReleaseBootWhen } from "@/components/boot/use-release-boot";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { RoadPublicScreen } from "@/components/road/road-public-screen";

export default function RoadRoute() {
  const trpcReady = useTrpcReady();
  useReleaseBootWhen(trpcReady);
  return (
    <>
      {Platform.OS === "web" ? (
        <Head>
          <title>道の状況（直近3時間）｜君斗りんくのすれ違ひ通信</title>
          <meta
            name="description"
            content="雪道の渋滞・通行止め・凍結など、みんなが知らせた直近3時間の道の状況を、知らせた場所の正確な位置で地図に出します。"
          />
        </Head>
      ) : null}
      {trpcReady ? (
        <RoadPublicScreen />
      ) : (
        <ScreenContainer containerClassName="bg-background" showFooter={false}>
          <BrandLoadingScreen />
        </ScreenContainer>
      )}
    </>
  );
}
