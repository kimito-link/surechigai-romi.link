// すれ違ひ通信の中の人のページ（足あと）。ここから kimito.link のプロフィールへ。X へは kimito.link から（人の表示ルール 2026-12-24）。
/**
 * 公開共有リンク /u/<slug>
 * 都道府県クリエイター一覧からタップすると、この人の軌跡（地図 + 最近の記録）を表示する。
 */
import { View, Text, StyleSheet, Pressable, Platform } from "react-native";
import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import MaterialIcons from "@/lib/icons/material-icons";
import { ScreenContainer } from "@/components/organisms/screen-container";
import { BrandLoadingScreen } from "@/components/atoms/brand-loading-screen";
import { PublicShareHeader, PUBLIC_SHARE_HEADER_CHROME_HEIGHT } from "@/components/organisms/public-share-header";
import { LazyWebTrailMap } from "@/lib/lazy-heavy-components";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { FollowersChip } from "@/components/molecules/followers-chip";
import { InlineLoginPrompt } from "@/components/molecules/inline-login-prompt";
import { AppDownloadCta } from "@/components/molecules/app-download-cta";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { hasClerkSessionInStorage } from "@/lib/has-clerk-session";
import { navigateReplace } from "@/lib/navigation";
import { goBackOrHome } from "@/components/molecules/native-subpage-bar";
import { useAuth } from "@/hooks/use-auth";
import { HeaderBackButton } from "@/components/molecules/header-back-button";
import { shouldShowGuestCta, type GuestCtaInput } from "@/lib/auth/auth-ready-policy";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { kimitoProfileButtonHref } from "@/lib/x/person-link";

/** 本人が kimito.link の公開ページを作る入口（管理画面）。ここからは作らない・公開しない */
const KIMITO_CREATE_PAGE_URL = "https://kimito.link/dashboard";
import {
  featureShareLocationFirst,
  parseShareLocationFromQuery,
} from "@/lib/ogp/share-meta";
import { color, palette, contentMaxWidth } from "@/theme/tokens";
import { useReleaseBootWhen } from "@/components/boot/use-release-boot";
import { rememberLpSource } from "@/lib/funnel/lp-signin-source";
import { PublicYearSummary } from "@/components/molecules/public-year-summary";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { navigate } from "@/lib/navigation/app-routes";
import { jstYear } from "@/modules/encounter/core/year-review";
import { yearReviewSeasonYear } from "@/modules/encounter/core/year-review-season";

function displayWho(name: string | null, username: string | null): string {
  if (name) return name;
  if (username) return `@${username.replace(/^@/, "")}`;
  return "この人";
}

/**
 * 認証プロバイダ chunk の解決待ちの間(app/_layout.tsx のプレースホルダ分岐)は
 * tRPC Provider が存在しないため、trpc.*.useQuery を呼ぶと
 * "Unable to find tRPC Context" で落ちる(enabled:false では防げない)。
 * この画面は未ログインでも見られる公開URLなので、useTrpcReady() が false の間は
 * 実際に tRPC を叩く ShareLocationScreenInner 自体をマウントしない。
 */
export default function ShareLocationScreen() {
  const trpcReady = useTrpcReady();
  useReleaseBootWhen(trpcReady);
  if (!trpcReady) {
    return (
      <ScreenContainer containerClassName="bg-background" showFooter={Platform.OS !== "web"} nativeTitle="軌跡">
        <BrandLoadingScreen />
      </ScreenContainer>
    );
  }
  return <ShareLocationScreenInner />;
}

/**
 * プロフィール行の中身（アイコン＋肩書き＋名前＋handle）。
 * 押下領域は呼び出し側の Pressable が持つので、ここは描画だけを担当する
 * （Pressable の中に Pressable を入れると、内側が押下を食って外側が無反応になる）。
 */
function ProfileHeaderContent({
  profileImage,
  who,
  fallbackInitial,
  username,
  followersCount,
  xLinked,
  linked = false,
}: {
  profileImage: string | null;
  who: string;
  fallbackInitial: string;
  username: string | null;
  followersCount: number | null | undefined;
  /** false=X の連携が1つも無いと確かめられた人（「X 未連携」）。null・undefined=分からない（「X アカウント不明」） */
  xLinked?: boolean | null;
  /** 行ごと押せる（kimito.link のページへ）ときだけ @ID をリンクの見た目にする */
  linked?: boolean;
}) {
  const followers =
    typeof followersCount === "number" && followersCount > 0 ? followersCount : null;
  return (
    <>
      {/* twitterHandle を渡さないと Clerk プロキシ(img.clerk.com)の画像しか
          候補にならず、それが壊れている場合に「君」等のイニシャル表示に落ちる
          （2026-07-31 実機で発生。Clerkは200を返すが実体1KBの空画像だった）。
          handle があれば unavatar フォールバックが効く。 */}
      <CreatorAvatar
        src={profileImage}
        alt={who}
        fallbackInitial={fallbackInitial}
        size={48}
        twitterHandle={username}
      />
      <View style={styles.profileText}>
        <Text style={styles.kicker}>キミの現在地を刻む</Text>
        <Text style={styles.whoLine} numberOfLines={2}>
          {who}
        </Text>
        {username ? (
          <>
            {/* 人の表示は4つセット（アイコン・名前・@ID・フォロワー数。2026-12-23 りんくさん）。
                数が無いときは作らず「フォロワー未取得」と出す */}
            <View style={styles.handleRow}>
              <Text style={[styles.handle, linked && styles.handleLink]}>
                @{username.replace(/^@/, "")}
              </Text>
              {followers !== null ? (
                <FollowersChip count={followers} compact />
              ) : (
                <Text style={styles.handleMissing}>フォロワー未取得</Text>
              )}
            </View>
          </>
        ) : (
          // @ID が無い人も4つの並びは崩さない（一覧の PersonIdentity と同じ言い方）。数は作らない
          <View style={styles.handleRow}>
            <Text style={styles.handleMissing}>
              {xLinked === false ? "X 未連携" : "X アカウント不明"}
            </Text>
            <Text style={styles.handleMissing}>フォロワー未取得</Text>
          </View>
        )}
      </View>
    </>
  );
}

/**
 * 見ている人がログインしているか。
 *
 * ★2026-12-23 全アプリ点検で発見（iPhone 1.0.3「ログイン済みなのに はじめる が出る」）:
 *   以前は `Platform.OS === "web"` のときだけ localStorage を見て、アプリでは常に「未ログイン」だった。
 *   この画面はアプリでは Web 版ではなくアプリの画面なのに、ログインの確認だけが Web 用の作りだった。
 * - Web: 公開 `/u/*` は Clerk を読まない軽いシェルなので、従来どおり保存された印で判定する。
 * - アプリ: 常に Clerk のプロバイダの中なので、ほかの画面と同じ useAuth() を使う。
 * 確認中は、ログイン向け・未ログイン向けのどちらも出さない（判断は lib/auth/auth-ready-policy.ts の1か所）。
 */
function useWebViewerAuth(): GuestCtaInput {
  // 静的に書き出した HTML と食い違わないよう、読むのは描画の後（従来どおり）。
  // webSessionHint を渡す＝Clerk を待たない: 静的 HTML にログインの誘いを含めたままにする（後から出すと画面がずれ、集客が落ちる）。
  const [webSessionHint, setWebSessionHint] = useState(false);
  useEffect(() => {
    setWebSessionHint(hasClerkSessionInStorage());
  }, []);
  return { platformOs: "web", isAuthenticated: false, isAuthReady: true, webSessionHint };
}

function useNativeViewerAuth(): GuestCtaInput {
  const { isAuthenticated, isAuthReadyForUI } = useAuth();
  return { platformOs: Platform.OS, isAuthenticated, isAuthReady: isAuthReadyForUI };
}

// Platform.OS はビルドごとに固定なので、フックの呼び順は変わらない。
const useViewerAuth = Platform.OS === "web" ? useWebViewerAuth : useNativeViewerAuth;

function ShareLocationScreenInner() {
  const params = useLocalSearchParams<{
    slug: string;
    area?: string;
    pref?: string;
    lat?: string;
    lng?: string;
    zoom?: string;
    v?: string;
    from?: string;
  }>();
  const { slug: slugParam } = params;
  const slug = typeof slugParam === "string" ? slugParam : slugParam?.[0] ?? "";
  const viewer = useViewerAuth();
  const showGuestPrompt = shouldShowGuestCta(viewer);
  // X を開けなかったことをユーザーに伝えるため（無言 false にしない）

  // シェアカード /s/<id> から来た人（?from=share）の流入元を、ログイン完了まで運ぶ（sign-in.tsx が lp_signin で数える）。
  // 未ログインのときだけ覚える。Cookie・ID なし、同じタブの sessionStorage だけ。
  const fromParam = params.from;
  useEffect(() => {
    if (Platform.OS !== "web" || hasClerkSessionInStorage()) return;
    rememberLpSource(fromParam);
  }, [fromParam]);

  // 年まとめ: 1月前半は前の年（年末にシェアされた /u を年明けに開く人が多い）。それ以外は今年
  const summaryYear = yearReviewSeasonYear() ?? jstYear();
  const { isAuthenticated: authContextSignedIn } = useAuth();
  const openLoginGuide = useLoginGuide();
  const handleCreateOwnYear = () => {
    // viewer はアプリでは useAuth、Web では保存済みの印。どちらかでログイン済みなら自分の年まとめへ
    // （Web の軽いシェルは isAuthenticated が常に false なので、保存済みの印 webSessionHint も見る。
    //   Clerk の読み込み待ちでログイン済みの人をログイン案内に送らない。2026-12-24 別 AI レビュー）
    if (viewer.isAuthenticated || viewer.webSessionHint === true || authContextSignedIn) {
      navigate.toReview("public_year", summaryYear);
      return;
    }
    openLoginGuide({ returnTo: `/review?from=public_year&year=${summaryYear}` });
  };

  const trailQuery = trpc.ogp.getTrailBySlug.useQuery(
    { slug, limit: 120 },
    {
      enabled: /^[A-Za-z0-9]{1,16}$/.test(slug),
      retry: 1,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 3000),
    },
  );

  const who = trailQuery.data
    ? displayWho(trailQuery.data.name, trailQuery.data.username)
    : "";
  const fallbackInitial = (trailQuery.data?.name || trailQuery.data?.username || "?").slice(0, 1);
  const kimitoHref = trailQuery.data
    ? kimitoProfileButtonHref({
        kimitoProfileUrl: trailQuery.data.kimitoProfileUrl,
        handle: trailQuery.data.username,
      })
    : null;
  const explicitShareLocation = useMemo(
    () =>
      parseShareLocationFromQuery({
        area: params.area,
        pref: params.pref,
        lat: params.lat,
        lng: params.lng,
        zoom: params.zoom,
        v: params.v,
      }),
    [params.area, params.pref, params.lat, params.lng, params.zoom, params.v],
  );
  const displayedLocations = useMemo(
    () =>
      trailQuery.data
        ? // URL の地点は誰でも書き換えられるので、一覧に無い地点は補わない（なりすまし対策）
          featureShareLocationFirst(trailQuery.data.locations, explicitShareLocation, {
            insertIfMissing: false,
          })
        : [],
    [trailQuery.data, explicitShareLocation],
  );

  return (
    <ScreenContainer
      containerClassName="bg-background"
      // アプリでは下のメニューを付ける（Web の公開 /u/ は Clerk を読まない軽いシェルなので従来どおり外す）。
      showFooter={Platform.OS !== "web"}
      headerSlotHeight={PUBLIC_SHARE_HEADER_CHROME_HEIGHT}
      /* アプリ: 他の画面と同じヘッダー（戻る・ロゴ・アカウント・メニュー）を ScreenContainer が出す（2026-12-23）。
         狭い画面で「軌跡」が版番号とログインボタンに押されないよう、画面名だけの細いヘッダーにする。
         Web: 公開 /u/ は Clerk を読まない軽いシェルなので、下の headerSlot（PublicShareHeader）のまま。 */
      headerProps={{
        title: "軌跡",
        variant: "compact",
        showLoginButton: showGuestPrompt,
        leftElement: <HeaderBackButton onPress={goBackOrHome} />,
      }}
      headerSlot={
        <PublicShareHeader
          title="軌跡"
          showLoginButton={showGuestPrompt}
          returnTo={`/u/${slug}`}
          leftElement={
            <Pressable
              onPress={goBackOrHome}
              accessibilityRole="button"
              accessibilityLabel="戻る"
              hitSlop={8}
              style={{ padding: 4 }}
            >
              <MaterialIcons name="arrow-back" size={24} color={palette.kimitoBlue} />
            </Pressable>
          }
        />
      }
    >
      {trailQuery.isLoading && <BrandLoadingScreen message="軌跡を読み込み中…" />}

      {trailQuery.isError && (
        <View style={styles.center}>
          <MaterialIcons name="link-off" size={48} color={color.textMuted} />
          <Text style={styles.errorTitle}>共有リンクが見つかりません</Text>
          <Text style={styles.errorText}>
            リンクの有効期限が切れたか、公開が停止されている可能性があります。
          </Text>
          <Pressable
            onPress={() => void trailQuery.refetch()}
            disabled={trailQuery.isFetching}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && !trailQuery.isFetching && { opacity: 0.85 },
              trailQuery.isFetching && { opacity: 0.6 },
            ]}
          >
            <MaterialIcons name="refresh" size={18} color={palette.kimitoBlue} />
            <Text style={styles.secondaryButtonText}>
              {trailQuery.isFetching ? "再読み込み中…" : "再読み込み"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => navigateReplace.toZukanTab()}
            style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.primaryButtonText}>都道府県別一覧へ</Text>
          </Pressable>
        </View>
      )}

      {trailQuery.data && (
        <LazyWebTrailMap
          visited={trailQuery.data.visited}
          locations={displayedLocations}
          userImageUrl={trailQuery.data.profileImage ?? undefined}
          onRefresh={() => void trailQuery.refetch()}
          isFetching={trailQuery.isFetching}
          emptyTitle={
            trailQuery.data.paused
              ? "位置情報の公開を一時停止中です"
              : "まだ正確な足あとがありません"
          }
          emptyText={
            trailQuery.data.paused
              ? "この人は現在、軌跡の公開を止めています。"
              : "チェックイン記録があると、ここに地図と足あとが表示されます。"
          }
          showSavedLocationHint
          topContent={
            <>
              {/* ★2026-08-16: 押せるのが @handle だけで、共有から来た人が最初に触る
                  アイコンと名前が無反応だった（「クリックできる箇所が全部でなかった」）。
                  プロフィール行ごと1つの押下領域にして、顔・名前・handle のどこを押しても
                  X が開くようにする。押せる範囲を広げるだけで、新しい UI 要素は足さない。 */}
              {/* 人の表示（2026-12-23 11:07 りんくさん）: 押すとその人の kimito.link プロフィール。
                  kimito.link の公開ページが無い人は、この画面がアプリ内のプロフィールなので押せない形にし、
                  X へは下の「X で見る」から（いきなり X へは飛ばさない）。 */}
              {/* 人の表示（2026-12-24 りんくさん「全部その固有のプロフィールページを用意しておいて、
                  その後に、そこから kimito.link に飛べるように」）: この足あとのページがすれ違ひの人のページ。
                  @ID が分かる人は全員、ここから kimito.link のプロフィールへ（公開ページ、無ければ kimito.link の中のプロフィール）。
                  X へは kimito.link のページから（ここに「X で見る」は置かない）。 */}
              {kimitoHref ? (
                <Pressable
                  onPress={() => void openExternalUrl(kimitoHref)}
                  accessibilityRole="link"
                  accessibilityLabel={`${who}の kimito.link プロフィールを開く`}
                  style={({ pressed }) => [styles.profileHeader, pressed && styles.handlePressed]}
                >
                  <ProfileHeaderContent
                    profileImage={trailQuery.data.profileImage}
                    who={who}
                    fallbackInitial={fallbackInitial}
                    username={trailQuery.data.username}
                    followersCount={trailQuery.data.followersCount}
                    xLinked={trailQuery.data.xLinked}
                    linked
                  />
                </Pressable>
              ) : (
                <View style={[styles.profileHeader, styles.profileHeaderStatic]}>
                  <ProfileHeaderContent
                    profileImage={trailQuery.data.profileImage}
                    who={who}
                    fallbackInitial={fallbackInitial}
                    username={trailQuery.data.username}
                    followersCount={trailQuery.data.followersCount}
                    xLinked={trailQuery.data.xLinked}
                  />
                </View>
              )}
              {kimitoHref || (trailQuery.data.isOwner && !trailQuery.data.kimitoProfileUrl) ? (
                <View style={styles.profileActions}>
                  {kimitoHref ? (
                    <Pressable
                      onPress={() => void openExternalUrl(kimitoHref)}
                      accessibilityRole="link"
                      accessibilityLabel={`${who}の kimito.link プロフィールを見る`}
                      style={({ pressed }) => [styles.profileActionButton, pressed && styles.handlePressed]}
                    >
                      <Text style={styles.profileActionText}>kimito.link のプロフィールを見る</Text>
                    </Pressable>
                  ) : null}
                  {/* 本人にだけ。押すと kimito.link の管理画面へ（ここからページを作ったり公開したりはしない） */}
                  {trailQuery.data.isOwner && !trailQuery.data.kimitoProfileUrl ? (
                    <Pressable
                      onPress={() => void openExternalUrl(KIMITO_CREATE_PAGE_URL)}
                      accessibilityRole="link"
                      accessibilityLabel="kimito.link でページを作る"
                      style={({ pressed }) => [styles.profileActionButton, pressed && styles.handlePressed]}
                    >
                      <Text style={styles.profileActionText}>kimito.link でページを作る</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {!trailQuery.data.paused ? (
                <PublicYearSummary
                  slug={slug}
                  year={summaryYear}
                  who={who}
                  onCreateOwn={handleCreateOwnYear}
                />
              ) : null}
              {showGuestPrompt ? (
                <View style={styles.bannerWrap}>
                  <InlineLoginPrompt headline="あなたの足あとも、地図に刻めます" />
                </View>
              ) : null}
            </>
          }
          bottomContent={
            /* 足あと一覧を最後まで見た人が、そのまま始められるようにする。
               上部バナーはスクロールで見えなくなるため、末尾にも導線を置く。

               ログイン導線とDL導線は出す条件が違う:
               - ログイン導線 … 未ログインの人にだけ必要
               - DL導線     … ログイン済みでもブラウザで見ているなら必要
                              （むしろその人が最も獲得に近い）
               AppDownloadCta 側でアプリ内・ストア未配信なら自動で消える。 */
            <>
              {showGuestPrompt ? (
                <View style={styles.bannerWrap}>
                  <InlineLoginPrompt
                    headline={
                      trailQuery.data.username
                        ? `@${trailQuery.data.username.replace(/^@/, "")} とすれ違ってみませんか`
                        : "この人とすれ違ってみませんか"
                    }
                    returnTo={`/u/${slug}`}
                  />
                </View>
              ) : null}
              <View style={styles.bannerWrap}>
                <AppDownloadCta
                  headline={
                    trailQuery.data.username
                      ? `@${trailQuery.data.username.replace(/^@/, "")} の足あとを、あなたの現在地からたどる`
                      : "この足あとを、あなたの現在地からたどる"
                  }
                />
              </View>
            </>
          }
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  profileActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  profileActionButton: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.kimitoBlue,
    backgroundColor: "#FFFFFF",
  },
  profileActionText: {
    color: palette.kimitoBlue,
    fontSize: 13,
    fontWeight: "800",
  },
  handleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  handleMissing: {
    fontSize: 12,
    color: "#64748B",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    color: color.textPrimary,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  errorText: {
    color: color.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  primaryButton: {
    marginTop: 8,
    backgroundColor: palette.kimitoBlue,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
  },
  primaryButtonText: {
    color: palette.white,
    fontSize: 15,
    fontWeight: "800",
  },
  secondaryButton: {
    marginTop: 4,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.kimitoBlue,
    backgroundColor: color.surface,
  },
  secondaryButtonText: {
    color: palette.kimitoBlue,
    fontSize: 14,
    fontWeight: "800",
  },
  profileHeader: {
    width: "100%",
    maxWidth: contentMaxWidth.standard,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
    flexWrap: "wrap",
    /* 行ごと押せるようにしたので、指で押せる高さと余白を確保する。 */
    minHeight: 44,
    paddingVertical: 4,
    /* Web では押せることをカーソルでも示す（RN Web は cursor を透過する）。 */
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  /* handle が無く押せない場合は、押せそうな見た目にしない
     （RN の CursorValue は "auto" | "pointer" のみ。"default" は型が許さない）。 */
  profileHeaderStatic: {
    ...(Platform.OS === "web" ? { cursor: "auto" as const } : null),
  },
  profileText: {
    flex: 1,
    minWidth: 160,
    gap: 2,
  },
  kicker: {
    color: palette.kimitoOrange,
    fontSize: 11,
    fontWeight: "800",
  },
  whoLine: {
    color: palette.kimitoBlue,
    fontSize: 18,
    fontWeight: "800",
  },
  handle: {
    color: "#1D9BF0",
    fontSize: 13,
    fontWeight: "700",
  },
  // 押せることを示す（Web ではカーソルも変える）
  handleLink: {
    textDecorationLine: "underline",
  },
  handlePressed: {
    opacity: 0.7,
  },
  bannerWrap: {
    width: "100%",
  },
});
