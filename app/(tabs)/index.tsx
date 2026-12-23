/**
 * ポスト画面 — 認証ゲート + 本体 chunk の遅延読み込み。
 * 未ログイン時は radar / tRPC / reanimated chunk を読まない。
 */
import { Platform } from "react-native";
import { useAuth } from "@/hooks/use-auth";
import { PostGuestScreen } from "@/components/post/post-guest-screen";
import { TabAuthenticatedShell } from "@/components/tabs/tab-authenticated-shell";
import { AuthenticatedScreenSlot } from "@/components/tabs/authenticated-screen-slot";
import { hasClerkSessionHint } from "@/lib/clerk-public-routes";
import { BrandLoadingScreen } from "@/components/atoms/brand-loading-screen";
import { useReleaseBootWhen } from "@/components/boot/use-release-boot";

export default function PostScreen() {
  const { isAuthenticated, isAuthReady, isAuthReadyForUI } = useAuth();
  // ゲストのヒーローが出たフレームで起動画面を外す。ヒント待ちの間は外さない。
  // ★2026-12-23: アプリには Web の cookie のようなログインの印が無い。印の有無で待つかを決めると、
  //   アプリは常に「印なし＝ゲスト」になり、ログイン済みでも起動直後に「はじめる」が出ていた。
  //   アプリでは Clerk の読み込み（最長 4 秒、lib/auth/auth-ready-policy.ts）を待ってから決める。
  const isNative = Platform.OS !== "web";
  const mayBeSignedIn = isNative || hasClerkSessionHint();
  const showGuestScreen = !isAuthenticated && (!mayBeSignedIn || isAuthReadyForUI);
  // アプリは Clerk の答えが出てから起動画面を外す。先に外すと、待機画面（BrandLoadingScreen）は
  // 起動後は地色だけの面になるので、最長 4 秒の無地の画面が見える（2026-12-24 別 AI レビューの指摘）。
  useReleaseBootWhen(showGuestScreen || (isNative && isAuthReadyForUI));

  if (!isAuthReadyForUI) {
    // ログイン済みヒントがあるのにゲスト用ヒーローを一瞬見せると
    // リロードのたびに画面がゲスト→認証UIへ切り替わってちらつく。
    // ヒントがある間は待機画面で待つ（ゲストには従来どおりヒーロー即表示）。
    // ★2026-10-05: 灰色の骨組み（ChunkFallback）をやめ、起動ベール(#romi-boot-veil)と同じ
    //   ブランドの待機画面に寄せた。iPhoneのホーム画面から開く(PWA)と、
    //   ベール → 無地 → 灰色の骨組み → 本編 と色の違う画面が1秒弱の間に4つ続き、
    //   「ちかちか」に見えた（実機の画面録画を120fpsで解析して確認）。
    //   BrandLoadingScreen は「ベール解除後に繋がっても絵が飛ばない」ように
    //   背景色・ロゴ・配置を揃えてある部品で、読み込み画面は全部これに寄せる、が元々の設計。
    if (mayBeSignedIn) {
      return <BrandLoadingScreen />;
    }
    return <PostGuestScreen />;
  }

  if (!isAuthenticated) {
    return <PostGuestScreen />;
  }

  if (!isAuthReady) {
    return <BrandLoadingScreen />;
  }

  return (
    <TabAuthenticatedShell screenName="PostTab">
      <AuthenticatedScreenSlot screen="post" />
    </TabAuthenticatedShell>
  );
}
