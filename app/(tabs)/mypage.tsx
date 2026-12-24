/**
 * マイページ — 認証ゲート。未ログイン時は tRPC / 設定 chunk を読まない。
 */
import { useAuth } from "@/hooks/use-auth";
import { OneTapGuestShell } from "@/components/organisms/one-tap-guest-shell";
import { MypageGuestPreview } from "@/components/organisms/one-tap-guest-previews";
import { BrandLoadingScreen } from "@/components/atoms/brand-loading-screen";
import { TabAuthenticatedShell } from "@/components/tabs/tab-authenticated-shell";
import { AuthenticatedScreenSlot } from "@/components/tabs/authenticated-screen-slot";
import { useReleaseBootWhen } from "@/components/boot/use-release-boot";
import { KimitoSiblingAppsSection } from "@/components/molecules/kimito-sibling-apps-section";

export default function MypageScreen() {
  const { isAuthenticated, isAuthReady, isAuthReadyForUI } = useAuth();
  const waiting = !isAuthReadyForUI || (isAuthenticated && !isAuthReady);
  useReleaseBootWhen(!waiting && !isAuthenticated);

  if (waiting) {
    return <BrandLoadingScreen />;
  }

  if (!isAuthenticated) {
    return (
      <OneTapGuestShell
        title="マイページ"
        headline="足あとと公開範囲を、ここで決める"
        preview={<MypageGuestPreview />}
        benefits={[
          { icon: "person", label: "プロフィール" },
          { icon: "visibility", label: "公開範囲" },
          { icon: "pause", label: "一時停止" },
        ]}
      >
        {/* 姉妹アプリへの入口（ログインしていなくても出す）。2026-12-24 */}
        <KimitoSiblingAppsSection />
      </OneTapGuestShell>
    );
  }

  return (
    <TabAuthenticatedShell screenName="MypageTab">
      <AuthenticatedScreenSlot screen="mypage" />
    </TabAuthenticatedShell>
  );
}
