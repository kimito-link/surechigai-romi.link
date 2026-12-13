/**
 * app/premium.tsx — プレミアムのペイウォール兼管理画面。
 *
 * 設計は docs/monetization-DESIGN.md B-5。構成は上から:
 *   1. 任意のプランであることを一文で
 *   2. 特典リスト（「いま使える」と「準備中」を分ける。準備中を使えるように見せない）
 *   3. ずっと無料で使えるもの（docs/ENTITLEMENTS.md の無料の行。無料の鉄則を売り文句の土台にする）
 *   4. 価格と購入ボタン
 *   5. 購入を復元（Apple 必須）
 *   6. 解約方法・自動更新の説明と規約/プライバシーへのリンク（Guideline 3.1.2 必須）
 *
 * ★価格・解約・自動更新の説明は平文で書く（法的ラベルに詩を混ぜない原則）。
 *
 * ★購入処理はネイティブのみ。Web は「アプリから購入してください」の案内に留める。
 *   Guideline 3.1.1 によりデジタル機能のアンロックは IAP 必須で、
 *   Web で外部決済に誘導すると反ステアリング規約に触れるため。
 *
 * ★このファイルに Clerk の React フック（useUser 等）を import しないこと。
 *   ClerkProvider は app/_layout.tsx で動的 import される設計のため、
 *   解決前に描画されるとアプリ全体が落ちる（2026-07-31 / 08-01 に2度発生）。
 *   認証状態は useAuth()（lib/auth-context 経由）で受け取る。
 *
 * ★色は semantic の color を使う（palette 直参照はコントラスト検証の外に出るため避ける）。
 */
import React, { useCallback, useEffect } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Link, Redirect, useLocalSearchParams, type Href } from "expo-router";
import Head from "expo-router/head";
import { useAuth } from "@/hooks/use-auth";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { FREE_FOREVER_FEATURES, splitPremiumFeatures, useIsPremium } from "@/lib/premium-features";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { trackFunnel } from "@/lib/funnel-track";
import { color } from "@/theme/tokens";
import { ScreenContainer } from "@/components/organisms/screen-container";

/** 解約導線。ストアの購読管理画面を開く（自前で解約させない＝ストアの規約どおり） */
const MANAGE_SUBSCRIPTION_URL = Platform.select({
  ios: "https://apps.apple.com/account/subscriptions",
  android: "https://play.google.com/store/account/subscriptions",
  default: "https://support.apple.com/ja-jp/HT202039",
}) as string;

/**
 * 購入導線を有効にするか。
 * RevenueCat SDK とストア商品の登録が済むまでは false（導線だけ用意して押させない）。
 * 設計 E-2 の順序どおり、SDK 導入後に true にする。
 */
const PURCHASE_AVAILABLE = false;

function Bullet({
  label,
  description,
  muted = false,
}: {
  label: string;
  description?: string;
  /** 準備中の特典。使えるものと見分けがつくよう控えめに描く */
  muted?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <Text style={{ color: muted ? color.textMuted : color.accentOrange, fontSize: 15, fontWeight: "800", lineHeight: 22 }}>
        ・
      </Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: muted ? color.textSecondary : color.textPrimary, lineHeight: 22 }}>
          {label}
        </Text>
        {description ? (
          <Text style={{ marginTop: 2, fontSize: 13, color: color.textMuted, lineHeight: 19 }}>
            {description}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 560,
        alignSelf: "center",
        borderRadius: 20,
        borderWidth: 1,
        borderColor: "rgba(0,66,123,0.15)",
        backgroundColor: color.surface,
        padding: 20,
        gap: 14,
      }}
    >
      {children}
    </View>
  );
}

function LinkText({ label }: { label: string }) {
  return (
    <Text
      style={{
        color: color.accentPrimary,
        fontSize: 14,
        fontWeight: "700",
        textDecorationLine: "underline",
        // タップ標的を 44px 以上にする（Apple HIG / WCAG 2.5.5）。
        // ★<Link> 側に minHeight を書いても web では <a> になって効かず、
        //   実測で 52x24 しか無かった（2026-08-01 の監査）。
        //   文字自身に上下パディングを持たせるのが確実。
        lineHeight: 20,
        paddingVertical: 12,
      }}
    >
      {label}
    </Text>
  );
}

/**
 * 「いまのご利用状態」カード。
 *
 * ★tRPC フックを呼ぶのはこの中だけ。
 *   ゲストは tRPC Provider が defer される経路があり（guest-web-providers.tsx）、
 *   その窓で `trpc.*.useQuery` を呼ぶと "Unable to find tRPC Context" で
 *   画面全体が ErrorBoundary に落ちる。`enabled: false` では防げないため、
 *   呼び出しコンポーネント自体をマウントしないことで回避する
 *   （nav-live-prefecture-panel.tsx と同じ型）。
 */
function PremiumStatusCard() {
  const { isPremium, isLoading } = useIsPremium();
  return (
    <Card>
      <Text style={{ fontSize: 13, fontWeight: "800", color: color.textMuted }}>
        いまのご利用状態
      </Text>
      {isLoading ? (
        <ActivityIndicator color={color.accentPrimary} />
      ) : (
        <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>
          {isPremium ? "プレミアムをご利用中です" : "無料でご利用中です"}
        </Text>
      )}
    </Card>
  );
}

export default function PremiumScreen() {
  // ★iOS では出さない（2026-11-21 build 556 却下 2.1(b)/3.1.2(c)）。導線はマイページで隠しているが、
  //   ディープリンク等で直に開かれても IAP 未提出の課金画面を見せないようマイページへ戻す。
  // ★Android も出さない（2026-12-05 課金会議）。Web(Stripe) で売り始めると、Android アプリに
  //   「まもなく」と出しつつ Web では買える食い違いになり、Play の外部購入誘導の規約にも触れうるため。
  if (Platform.OS !== "web") return <Redirect href={"/(tabs)/mypage" as Href} />;
  return <PremiumScreenBody />;
}

function PremiumScreenBody() {
  const { isAuthenticated, isAuthReady } = useAuth();
  /* ★login() を直に呼ばない（Guideline 4.8）。理由は photo-import-screen.tsx と同じ。 */
  const openLoginGuide = useLoginGuide();
  const trpcReady = useTrpcReady();
  // 購入ボタンの活性判定に使う。状態カードを出せないときは常に false（フェイルクローズ）
  const isPremium = false;

  const openManage = useCallback(() => {
    void Linking.openURL(MANAGE_SUBSCRIPTION_URL);
  }, []);

  /** 購入・復元。SDK 導入までは押せないので中身は空。 */
  const onPurchase = useCallback(() => {
    // RevenueCat 導入時にここで Purchases.purchasePackage / restorePurchases を呼ぶ。
  }, []);

  // 課金ファネル: どの入口から来たか（/premium?entry=mypage_tile 等）。未知の値はサーバーが捨てる
  const { entry } = useLocalSearchParams<{ entry?: string }>();
  const funnelEntry = typeof entry === "string" ? entry : undefined;
  useEffect(() => {
    trackFunnel("paywall_view", funnelEntry);
  }, [funnelEntry]);

  /** 申し込みボタン。復元ボタンとは分けて「購入を始めた」だけを数える */
  const onStartPurchase = useCallback(() => {
    trackFunnel("checkout_start", funnelEntry);
    onPurchase();
  }, [funnelEntry, onPurchase]);

  const showNativePurchase = Platform.OS !== "web" && isAuthenticated;
  const premiumFeatures = splitPremiumFeatures();

  return (
    <ScreenContainer style={{ backgroundColor: color.bg }} edges={["top", "bottom"]} nativeTitle="プレミアム">
      {Platform.OS === "web" ? (
        <Head>
          <title>プレミアム｜君斗りんくのすれ違ひ通信</title>
          <meta
            name="description"
            content="足あとの記録と再訪はずっと無料です。プレミアムは広告を表示しないなどの特典をまとめた、このアプリを続けていくための任意の月額プランです。"
          />
        </Head>
      ) : null}

      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingVertical: 28,
          paddingBottom: 56,
          gap: 16,
        }}
      >
        <View style={{ width: "100%", maxWidth: 560, alignSelf: "center", gap: 6 }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: color.textPrimary }}>
            プレミアム
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 23, color: color.textSecondary }}>
            このアプリを続けていくための、任意の月額プランです。
            無料で使える範囲は、この先も狭めません。
          </Text>
        </View>

        {/* 現在の状態。tRPC が使える認証済みのときだけ出す */}
        {isAuthReady && isAuthenticated && trpcReady ? <PremiumStatusCard /> : null}

        {/* 特典。いま使えるものと準備中を分け、準備中を使えるように見せない */}
        <Card>
          <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>
            プレミアムでいま使えること
          </Text>
          <View style={{ gap: 12 }}>
            {premiumFeatures.available.map((feature) => (
              <Bullet key={feature.key} label={feature.label} description={feature.description} />
            ))}
          </View>
          {premiumFeatures.upcoming.length > 0 ? (
            <View
              style={{
                gap: 12,
                marginTop: 4,
                paddingTop: 14,
                borderTopWidth: 1,
                borderTopColor: color.border,
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: "800", color: color.textSecondary }}>
                準備中（今後のアップデートで加わる予定）
              </Text>
              {premiumFeatures.upcoming.map((feature) => (
                <Bullet key={feature.key} label={feature.label} description={feature.description} muted />
              ))}
            </View>
          ) : null}
        </Card>

        {/* ずっと無料で使えるもの（docs/ENTITLEMENTS.md の鉄則: 無料のものを後から有料に移さない） */}
        <Card>
          <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>
            無料でずっと使えること
          </Text>
          <View style={{ gap: 8 }}>
            {FREE_FOREVER_FEATURES.map((label) => (
              <Bullet key={label} label={label} />
            ))}
          </View>
        </Card>

        {/* 料金と購入 */}
        <Card>
          <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>料金</Text>
          {/* 価格はストアAPIから取得する方針のため、確定前はハードコードしない */}
          <Text style={{ fontSize: 14, lineHeight: 21, color: color.textSecondary }}>
            月額の自動更新サブスクリプションです。価格はご利用のストアに表示される金額が正となります。
          </Text>

          {/* Web では申し込みを受け付けない（docs/ENTITLEMENTS.md）。ログインの有無にかかわらず案内だけ出す。
              以前はゲストに「ログインして続ける」を出していたが、ログインしても申し込めなかった */}
          {Platform.OS === "web" ? (
            <View
              style={{
                borderRadius: 12,
                backgroundColor: color.surfaceEmphasis,
                padding: 14,
              }}
            >
              <Text style={{ fontSize: 14, lineHeight: 21, color: color.textSecondary }}>
                お申し込みの受付は、まだ始まっていません。
                受付が始まるまで、料金がかかることはありません。
              </Text>
            </View>
          ) : isAuthReady && !isAuthenticated ? (
            <Pressable
              onPress={() => openLoginGuide()}
              accessibilityRole="button"
              style={{
                minHeight: 48,
                borderRadius: 14,
                backgroundColor: color.accentPrimary,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
              }}
            >
              <Text style={{ color: color.textOnAccent, fontSize: 16, fontWeight: "800" }}>
                ログインして続ける
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onStartPurchase}
              disabled={!PURCHASE_AVAILABLE || isPremium}
              accessibilityRole="button"
              accessibilityState={{ disabled: !PURCHASE_AVAILABLE || isPremium }}
              style={{
                minHeight: 48,
                borderRadius: 14,
                backgroundColor:
                  !PURCHASE_AVAILABLE || isPremium ? color.textDisabled : color.accentPrimary,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
              }}
            >
              <Text style={{ color: color.textOnAccent, fontSize: 16, fontWeight: "800" }}>
                {isPremium
                  ? "ご利用中です"
                  : PURCHASE_AVAILABLE
                    ? "プレミアムに申し込む"
                    : "まもなくご利用いただけます"}
              </Text>
            </Pressable>
          )}

          {/* 購入の復元（Apple 必須）。ネイティブのみ */}
          {showNativePurchase ? (
            <Pressable
              onPress={onPurchase}
              disabled={!PURCHASE_AVAILABLE}
              accessibilityRole="button"
              style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
            >
              <LinkText label="購入を復元する" />
            </Pressable>
          ) : null}
        </Card>

        {/* 法的説明（Guideline 3.1.2 必須・平文で書く） */}
        <Card>
          <Text style={{ fontSize: 16, fontWeight: "800", color: color.textPrimary }}>
            自動更新と解約について
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: color.textSecondary }}>
            本プランは月額の自動更新サブスクリプションです。期間終了の24時間前までに解約されない場合、
            同じ期間で自動的に更新され、ストアに登録されたお支払い方法に請求されます。
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: color.textSecondary }}>
            解約はいつでも可能です。解約後も、お支払い済みの期間が終わるまではプレミアムをご利用いただけます。
            解約のお手続きはアプリ内ではなく、ご利用のストアの購読管理画面から行っていただきます。
          </Text>

          <Pressable
            onPress={openManage}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <LinkText label="購読の管理・解約はこちら" />
          </Pressable>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 4 }}>
            {/* ★<Link> はネイティブで <Text> になり、minHeight（押せる高さ）が効かない。
                 購読画面の規約リンクは審査（3.1.2）で見られる箇所なので Link asChild + Pressable にする。 */}
            <Link href={"/terms" as Href} asChild>
              <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
                <LinkText label="利用規約" />
              </Pressable>
            </Link>
            <Link href={"/privacy" as Href} asChild>
              <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
                <LinkText label="プライバシーポリシー" />
              </Pressable>
            </Link>
          </View>
        </Card>
      </ScrollView>
    </ScreenContainer>
  );
}
