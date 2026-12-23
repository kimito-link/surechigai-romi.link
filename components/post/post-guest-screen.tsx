/**
 * ポスト画面 — 未ログイン guest 向け軽量 UI。
 * LCP: ヘッダー + タグライン + CTA を初回 paint で同期描画。
 * 下部には「使うユーザーが見える」旅人ランキング・X絵札OGPプレビュー・ゆっくり掛け合いを同期描画し、
 * tRPC準備完了後は公開クエリ（activePrefectures）の実データを重ねる。
 * ★偽の数字は出さない（2026-12-05）: 人数・県の順位は実データだけ。架空の @ハンドル・ポイント・順位・割合は持たせない
 *   （__tests__/guest-screen-no-fake-numbers.test.ts）。
 * ★見本の人（2026-12-23 20:07 JST りんく）: 実在するゆっくり3人（@yukkurilink・@yukkurikonta・@yukkuritanunee）だけを
 *   demoPersonCard で出し、【デモ】を付ける。県の人数・順位には混ぜない。押すと各自の kimito.link のページ。
 */
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import MaterialIcons from "@/lib/icons/material-icons";
import { loginCtaNote } from "@/lib/native-app-shell";
import { BrandTagline } from "@/components/molecules/brand-tagline";
import { MARKETING_URL } from "@/lib/site-urls";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { KimitoLoginCta } from "@/components/molecules/kimito-login-cta";
import { AppDownloadCta } from "@/components/molecules/app-download-cta";
import { SIGN_IN_AUTO_X_HREF } from "@/lib/clerk-route";
import { RadarGuestPreview } from "@/components/organisms/one-tap-guest-previews";
import { useLoginGuide } from "@/hooks/use-login-guide";
import { color, palette, touchTarget } from "@/theme/tokens";
import {
  GuestHomeShellHeader,
  GUEST_HOME_HEADER_HEIGHT,
} from "@/components/post/guest-home-shell-header";
import { navigate } from "@/lib/navigation";
import { DEMO_LABEL, DEMO_PEOPLE, demoPersonCard } from "@/lib/x/person-link";
import { openPersonCard } from "@/lib/x/open-person-card";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { useWebSideNavActive } from "@/components/organisms/web-side-nav";
import { WEB_APP_FOOTER_HEIGHT } from "@/components/organisms/web-app-footer";

const AVATAR_RINKU = require("@/assets/images/characters/link/link-yukkuri-smile-mouth-open.png");
const AVATAR_KONTA = require("@/assets/images/characters/konta/kitsune-yukkuri-smile-mouth-open.png");
const AVATAR_TANUNE = require("@/assets/images/characters/tanunee/tanuki-yukkuri-smile-mouth-open.png");

const GUEST_HOME_BENEFITS = [
  {
    icon: "place",
    label: "足あと",
    sub: "正確に残す",
    href: "/(tabs)/checkin" as const,
  },
  {
    icon: "public",
    label: "さがす",
    sub: "みんなの県",
    href: "/(tabs)/zukan" as const,
  },
  {
    icon: "map",
    label: "軌跡",
    sub: "聖地をたどる",
    href: "/(tabs)/map" as const,
  },
] as const;

/**
 * 使い方の見本（【デモ】）。人は DEMO_PEOPLE の3人だけ（名前・@ID は demoPersonCard から取る）。
 * フォロワー数は作らない（「フォロワー未取得」）。点数・順位は持たせない。
 */
type ShowcaseCharacter = {
  id: "rinku" | "konta" | "tanunee";
  prefecture: string;
  categoryLabel: string;
  quote: string;
  avatarSource: number | { uri: string };
};

const SHOWCASE_CHARACTERS: ShowcaseCharacter[] = [
  {
    id: "rinku",
    prefecture: "東京都",
    categoryLabel: "#聖地巡礼 #配信・VTuber",
    quote: "秋葉原と渋谷で聖地巡礼中！",
    avatarSource: AVATAR_RINKU,
  },
  {
    id: "konta",
    prefecture: "大阪府",
    categoryLabel: "#推し活 #グルメ",
    quote: "ライブ遠征の足あと記録中！",
    avatarSource: AVATAR_KONTA,
  },
  {
    id: "tanunee",
    prefecture: "愛知県",
    categoryLabel: "#聖地巡礼 #温泉・サウナ",
    quote: "週末ドライブで全国図鑑埋め！",
    avatarSource: AVATAR_TANUNE,
  },
];

const FOLLOWER_LOOP_STEPS = [
  {
    step: "1",
    title: "ライブ会場・聖地・街でチェックイン",
    desc: "ボタンを押すと、いる場所が正確な位置のまま地図に残ります。",
  },
  {
    step: "2",
    title: "同じ場所を通った人とすれ違ひ",
    desc: "過去30日に同じあたりを通った人から封筒が届きます。𝕏 にシェアした地図カードからも、同じ場所に行った人が見つかります。",
  },
  {
    step: "3",
    title: "続きは 𝕏 で",
    desc: "相手の普段のポストや「#推し活 #聖地巡礼」が見えるので、気が合う人をフォローできます。",
  },
] as const;

const YUKKURI_DIALOGUES = [
  {
    speaker: "りんく",
    role: "ナビゲーター",
    avatar: AVATAR_RINKU,
    accentColor: palette.kimitoBlue,
    bgTint: "#F8FAFC",
    align: "left" as const,
    text: "「イベントや聖地に行ったのに、同じ趣味の人とつながらない…」ってことない？ すれ違ひ通信なら、歩いた場所がそのまま 𝕏 の名刺になるよ！",
  },
  {
    speaker: "こん太",
    role: "遠征・推し活",
    avatar: AVATAR_KONTA,
    accentColor: palette.gray900,
    bgTint: "#F8FAFC",
    align: "right" as const,
    text: "地図に自分の 𝕏 の丸アイコンが浮かんで「渋谷区にいるよ！」って絵札でシェアできるから、同じ界隈の人が「あ、いたいた！」ってフォローしてくれるんだね！",
  },
  {
    speaker: "たぬ姉",
    role: "全国図鑑マスター",
    avatar: AVATAR_TANUNE,
    accentColor: palette.kimitoBlue,
    bgTint: "#F8FAFC",
    align: "left" as const,
    text: "使えば使うほどすれ違ひランキングや都道府県図鑑も育って、同じ興味関心のフォロワーが集まるよ。新しいパスワード不要、𝕏 で1タップで始めよう！",
  },
] as const;

/** 分割ウィンドウ・タブレット・PC（>= 720px）では2カラムのダッシュボード構成に切り替える */
const SPLIT_LAYOUT_MIN_WIDTH = 720;

type ActivePrefectureRow = { prefecture: string; peopleCount: number; liveCount: number };

function GuestLiveRankingSection({ isSplitLayout }: { isSplitLayout: boolean }) {
  /* tRPC Provider の解決前に useQuery を呼ぶと画面ごと落ちる（guest-place-context.tsx と同じゲート）。
     準備前は数字を出さない（固定の見せ数字で埋めない）。 */
  const trpcReady = useTrpcReady();
  if (!trpcReady) {
    return <GuestRankingBoardView isSplitLayout={isSplitLayout} topPrefectures={null} totalPeople={null} />;
  }
  return <GuestLiveRankingSectionLive isSplitLayout={isSplitLayout} />;
}

function GuestLiveRankingSectionLive({ isSplitLayout }: { isSplitLayout: boolean }) {
  const { data, isError } = trpc.zukan.activePrefectures.useQuery(undefined, {
    staleTime: 60_000,
    retry: 1,
  });
  // ★取得に失敗したら「読み込み中…」のまま止めず、0件と同じ案内（最初の1人になろう）にする。
  //   2026-12-07 iOS 1.0.2 が「Unable to load contents」(2.1(a)) で却下。読み込み中が消えない画面は失敗に見える。
  const topPrefectures = data
    ? [...data.prefectures].sort((a, b) => b.peopleCount - a.peopleCount).slice(0, 3)
    : isError
      ? []
      : null;
  return (
    <GuestRankingBoardView
      isSplitLayout={isSplitLayout}
      topPrefectures={topPrefectures}
      totalPeople={data ? data.totalPeople : isError ? 0 : null}
    />
  );
}

function GuestRankingBoardView({
  isSplitLayout,
  topPrefectures,
  totalPeople,
}: {
  isSplitLayout: boolean;
  /** null = まだ読み込み中（数字を出さない） */
  topPrefectures: ActivePrefectureRow[] | null;
  /** null = まだ読み込み中。直近24時間に足あとを公開した実際の人数 */
  totalPeople: number | null;
}) {
  return (
    <View style={styles.sectionCard}>
      {/* セクションヘッダー */}
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionHeaderLeft}>
          <Image
            source={AVATAR_RINKU}
            accessibilityLabel="りんく案内アイコン"
            style={styles.sectionMascotAvatar}
            contentFit="cover"
          />
          <View style={styles.sectionTitleWrap}>
            <View style={styles.sectionKickerRow}>
              <Text style={styles.sectionKickerText}>
                いま歩いている人
              </Text>
              {totalPeople !== null ? (
                <View style={styles.liveCountPill}>
                  <View style={styles.kickerDot} />
                  <Text style={styles.liveCountPillText}>
                    {totalPeople > 0
                      ? `直近24時間に ${totalPeople}人が足あと公開`
                      : "最初の1人になろう"}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.sectionTitle}>
              いま人が集まる県と、使い方の見本
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="みんなの現在地・全国図鑑を見る"
          onPress={() => navigate.toTabPath("/(tabs)/zukan")}
          style={({ pressed }) => [
            styles.sectionActionBtn,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.sectionActionBtnText}>全国図鑑を見る</Text>
          <MaterialIcons name="chevron-right" size={16} color={palette.kimitoBlue} />
        </Pressable>
      </View>

      <Text style={styles.sectionLeadText}>
        県の人数は、直近24時間に足あとを公開した実際の人数です。下の【デモ】の3人（ゆっくりりんく・こん太・たぬ姉）は使い方の見本で、人数には入っていません。
      </Text>

      {/* 実データ: いま人が集まる県 TOP3（zukan.activePrefectures） */}
      <View style={styles.rankColumnsWrap}>
        <View style={styles.rankColCard}>
          <View style={styles.rankColHeader}>
            <MaterialIcons name="place" size={16} color={palette.kimitoBlue} />
            <Text style={styles.rankColTitle}>いま人が集まる県 TOP3</Text>
          </View>
          {topPrefectures === null ? (
            <Text style={styles.rankRowSub}>読み込み中…</Text>
          ) : topPrefectures.length === 0 ? (
            <Text style={styles.rankRowSub}>
              まだ集計中です。足あとを公開して、最初の1人になろう。
            </Text>
          ) : (
            topPrefectures.map((pref, idx) => (
              <Pressable
                key={pref.prefecture}
                accessibilityRole="button"
                accessibilityLabel={`${idx + 1}位 ${pref.prefecture} ${pref.peopleCount}人`}
                onPress={() => navigate.toZukanPrefecture(pref.prefecture)}
                style={({ pressed }) => [
                  styles.rankRowItem,
                  styles.rankRowPressable,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View
                  style={[
                    styles.rankNumCircle,
                    idx === 0
                      ? styles.rankBadgeGold
                      : idx === 1
                        ? styles.rankBadgeSilver
                        : styles.rankBadgeBronze,
                  ]}
                >
                  <Text style={styles.rankNumText}>{idx + 1}</Text>
                </View>
                <View style={styles.rankRowBody}>
                  <Text style={styles.rankRowName} numberOfLines={1}>
                    {pref.prefecture}
                  </Text>
                  <Text style={styles.rankRowSub} numberOfLines={2}>
                    タップして県の旅人を見る
                  </Text>
                </View>
                <Text style={styles.rankRowVal}>{pref.peopleCount}人</Text>
              </Pressable>
            ))
          )}
        </View>
      </View>

      {/* 使い方の見本（【デモ】のゆっくり3人。点数・順位は付けない。押すと各自の kimito.link のページ） */}
      <View style={[styles.travelerTilesGrid, isSplitLayout && styles.travelerTilesGridRow]}>
        {SHOWCASE_CHARACTERS.map((t) => {
          const card = demoPersonCard(t.id);
          return (
            <Pressable
              key={t.id}
              accessibilityRole="link"
              accessibilityLabel={card.ariaLabel ?? undefined}
              onPress={() => openPersonCard(card)}
              style={({ pressed, hovered }) => [
                styles.travelerTile,
                Platform.OS === "web" && (hovered as boolean) && styles.benefitItemHover,
                pressed && { opacity: 0.88 },
              ]}
            >
              <View style={styles.travelerTileTop}>
                <View style={styles.travelerAvatarWrap}>
                  <Image
                    source={t.avatarSource}
                    accessibilityLabel={`${card.name}のアイコン`}
                    style={styles.travelerAvatarImg}
                    contentFit="cover"
                  />
                </View>
                <View style={styles.travelerMetaCol}>
                  <View style={styles.travelerNameRow}>
                    <Text style={styles.travelerName} numberOfLines={1}>
                      {card.name}
                    </Text>
                    <View style={styles.travelerPrefBadge}>
                      <Text style={styles.travelerPrefBadgeText} numberOfLines={1}>
                        {t.prefecture}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.travelerHandle} numberOfLines={1}>
                    {card.handleLabel} · {card.followersLabel}
                  </Text>
                  <Text style={styles.travelerCategory} numberOfLines={1}>
                    {t.categoryLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.travelerQuoteBox}>
                {/* 375pt 幅で「…」に切れていた（2026-11-21 Guideline 4 却下）。折り返して全文を出す */}
                <Text style={styles.travelerQuoteText}>
                  💬 「{t.quote}」
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** LP .ofuda-card 再現: X タイムラインにシェアされる「顔アイコン入り現在地絵札」プレビュー */
function OfudaShareCardPreview() {
  return (
    <View style={styles.ofudaCard}>
      <View style={styles.ofudaTopRow}>
        <View style={styles.ofudaBrandBadge}>
          <Text style={styles.ofudaBrandBadgeText}>
            𝕏 絵札シェア（OGP実物プレビュー）
          </Text>
        </View>
        <Text style={styles.ofudaDomainText}>surechigai.kimito.link</Text>
      </View>

      <View style={styles.ofudaMapStage}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 360 150"
          preserveAspectRatio="xMidYMid slice"
        >
          <Rect x="0" y="0" width="360" height="150" fill="#081226" />
          {/* 経緯度グリッド */}
          <Line x1="0" y1="38" x2="360" y2="38" stroke="#162B4D" strokeWidth="1" />
          <Line x1="0" y1="75" x2="360" y2="75" stroke="#162B4D" strokeWidth="1" />
          <Line x1="0" y1="112" x2="360" y2="112" stroke="#162B4D" strokeWidth="1" />
          <Line x1="90" y1="0" x2="90" y2="150" stroke="#162B4D" strokeWidth="1" />
          <Line x1="180" y1="0" x2="180" y2="150" stroke="#162B4D" strokeWidth="1" />
          <Line x1="270" y1="0" x2="270" y2="150" stroke="#162B4D" strokeWidth="1" />
          {/* 日本列島シルエット風ポリゴン */}
          <Path
            d="M70 118 L112 96 L158 88 L204 72 L248 52 L288 30 L298 44 L256 68 L216 86 L166 102 L118 114 Z"
            fill="#12284C"
            stroke="#274C85"
            strokeWidth="1.5"
          />
          {/* 全国の光る足あとドット */}
          <Circle cx="122" cy="102" r="4" fill="#38BDF8" />
          <Circle cx="156" cy="92" r="4.5" fill="#38BDF8" />
          <Circle cx="256" cy="48" r="4" fill="#38BDF8" />
          {/* 現在地（東京・渋谷）の光輪 */}
          <Circle cx="204" cy="78" r="34" fill="#FF8C2426" stroke="#FF8C24" strokeWidth="1.5" />
          <Circle cx="204" cy="78" r="18" fill="#FF8C2444" />
        </Svg>

        {/* 中央に浮かぶ X 丸アイコン + 「渋谷区 にいるよ」吹き出し */}
        <View style={styles.ofudaPinOverlay} pointerEvents="none">
          <View style={styles.ofudaSpeechBubble}>
            <Text style={styles.ofudaSpeechText} numberOfLines={1}>
              渋谷区 にいるよ
            </Text>
          </View>
          <View style={styles.ofudaAvatarRing}>
            <Image
              source={AVATAR_RINKU}
              accessibilityLabel="絵札上のXアイコン"
              style={styles.ofudaAvatarImg}
              contentFit="cover"
            />
          </View>
          <View style={styles.ofudaHandlePill}>
            <Text style={styles.ofudaHandlePillText} numberOfLines={1}>
              {DEMO_LABEL}@{DEMO_PEOPLE.rinku.username} · #聖地巡礼
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.ofudaBottomCaption}>
        <Text style={styles.ofudaBottomTitle}>
          地図に浮かぶ丸は、あなたの 𝕏 の顔。
        </Text>
        <Text style={styles.ofudaBottomSub}>
          ひと目で「誰が・どこに・何の趣味で」いるかがタイムラインに伝わり、同じ興味の人からフォローされます。
        </Text>
      </View>
    </View>
  );
}

export function PostGuestScreen() {
  const tabInset = useTabBarInset();
  const openLoginGuide = useLoginGuide();
  const { width, height } = useWindowDimensions();
  const sideNavActive = useWebSideNavActive();

  const isSplitLayout = width >= SPLIT_LAYOUT_MIN_WIDTH;
  const headerOffset = Platform.OS === "web" ? GUEST_HOME_HEADER_HEIGHT : 0;
  const bottomChrome = sideNavActive ? WEB_APP_FOOTER_HEIGHT + 16 : tabInset;
  const availableHeight = Math.max(480, height - headerOffset - bottomChrome);
  /* ★2026-10-18: 下限 216 → 244。レーダーの人物（吹き出し+アイコン+ハッシュタグ）は約115px要り、
  上の余白44+下のカード68と合わせて約227px、右のアバターは14px下がるのでさらに約8px。
     216だと、短い画面で下のカードがハッシュタグの下半分を隠した（232でも右端がわずかに切れたため 244）。 */
  const mobileRadarHeight = Math.max(244, Math.min(256, Math.round(height * 0.28)));

  const xSuperpowerMiniStrip = (
    <View style={styles.xMiniStrip}>
      <View style={styles.xMiniAvatarStack}>
        <Image
          source={AVATAR_RINKU}
          accessibilityLabel="りんく"
          style={styles.xMiniAvatar}
          contentFit="cover"
        />
        <Image
          source={AVATAR_KONTA}
          accessibilityLabel="こん太"
          style={styles.xMiniAvatar}
          contentFit="cover"
        />
        <Image
          source={AVATAR_TANUNE}
          accessibilityLabel="たぬ姉"
          style={styles.xMiniAvatar}
          contentFit="cover"
        />
      </View>
      <View style={styles.xMiniTextCol}>
        <Text style={styles.xMiniTitle} numberOfLines={2}>
          使うほど同じ趣味の 𝕏 フォロワーが増える！
        </Text>
        <Text style={styles.xMiniSub} numberOfLines={2}>
          #推し活 #聖地巡礼 #配信 · 顔が見える絵札＆30日交差
        </Text>
      </View>
    </View>
  );

  const benefitCards = (
    <View style={[styles.benefits, isSplitLayout && styles.benefitsSplit]}>
      {GUEST_HOME_BENEFITS.map((benefit) => (
        <Pressable
          key={benefit.label}
          accessibilityRole="button"
          accessibilityLabel={`${benefit.label} — ${benefit.sub}`}
          onPress={() => navigate.toTabPath(benefit.href)}
          style={({ pressed, hovered }) => [
            styles.benefitItem,
            Platform.OS === "web" && (hovered as boolean) && styles.benefitItemHover,
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={styles.benefitIconBadge}>
            <MaterialIcons
              name={benefit.icon}
              size={18}
              color={palette.kimitoBlue}
            />
          </View>
          <Text style={styles.benefitText} numberOfLines={2}>
            {benefit.label}
          </Text>
          <Text style={styles.benefitSubText} numberOfLines={2}>
            {benefit.sub}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const ctaSection = (
    <View style={[styles.ctaBlock, isSplitLayout && styles.ctaBlockSplit]}>
      <KimitoLoginCta
        signInHref={SIGN_IN_AUTO_X_HREF}
        onPress={() => openLoginGuide({ returnTo: "/" })}
      />
      <Text style={styles.ctaNote}>{loginCtaNote()}</Text>
    </View>
  );

  /* ★自分のアプリ（Google Play / App Store）への導線（2026-11-22・web-ios-android 15_APP_LINK_FROM_WEB）。
     配信中のストアだけ・端末に合うものだけ・アプリの中では出さない（判定は AppDownloadCta）。
     ログインの主ボタンより下に置き、最初の画面の「コピー → レーダー → ボタン」は崩さない。 */
  const appDownloadNode = (
    <AppDownloadCta
      headline="アプリでも、すれ違ひ通信"
      note="ホーム画面のアイコンから、いつでもすぐに開けます"
    />
  );

  const marketingLinkNode = (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="kimito.link 公式の紹介ページ"
      onPress={() => {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          window.location.assign(MARKETING_URL);
          return;
        }
        // ★以前はネイティブで何もしなかった（押しても無反応。2026-11-13 の総点検で発見）。
        void openExternalUrl(MARKETING_URL);
      }}
      style={[styles.marketingLink, isSplitLayout && styles.marketingLinkSplit]}
    >
      <Text style={styles.marketingLinkText}>
        kimito.link 公式の紹介ページ
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <GuestHomeShellHeader />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerOffset + (isSplitLayout ? 16 : 10),
            paddingBottom: bottomChrome + 24,
            minHeight: height,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ファーストビュー: レーダー上の顔アイコン ＋ 1タップXログイン */}
        {isSplitLayout ? (
          <View style={[styles.splitContainer, { minHeight: Math.min(540, availableHeight - 40) }]}>
            <View
              style={styles.splitMapPane}
              testID="guest-home-radar-preview"
            >
              <RadarGuestPreview />
            </View>
            <View style={styles.splitSidePane}>
              <View style={styles.heroSplit}>
                <View style={styles.kickerPill}>
                  <View style={styles.kickerDot} />
                  <Text style={styles.kickerText}>
                    𝕏 連携 · 歩くほど同じ趣味のフォロワーが増える
                  </Text>
                </View>
                <BrandTagline compact={false} align="left" lcpProminent />
                <Text style={styles.heroSubSplit}>
                  同じ聖地・イベント・街を歩いた「同じ興味関心」の 𝕏 ユーザーとすれ違ひ通信。使えば使うほど、気が合う仲間とフォロワーが自然に集まります。
                </Text>
              </View>
              {xSuperpowerMiniStrip}
              {ctaSection}
              {benefitCards}
              {appDownloadNode}
            </View>
          </View>
        ) : (
          <View style={styles.mobileContainer}>
            {/* ★2026-11-13 スマホの最初の画面は「コピー → レーダー → ボタン」だけにする。
                「フォロワーが増える」が帯・小見出し・帯の3回出ていて、kimito.link 本体や Voice の
                「1画面1メッセージ」と比べて詰め込みすぎだった（実機で確認）。 */}
            <View style={styles.hero}>
              <BrandTagline compact={false} align="center" lcpProminent />
              <Text style={styles.heroSub}>
                同じ聖地・街を歩いた 𝕏 仲間と交差してフォロワーが増える
              </Text>
            </View>
            <View
              style={[styles.previewWrap, { height: mobileRadarHeight }]}
              testID="guest-home-radar-preview"
            >
              <RadarGuestPreview />
            </View>
            {ctaSection}
            {benefitCards}
            {appDownloadNode}
          </View>
        )}

        {/* セクション1: 旅人タイル＆3部門すれ違ひランキング（tsuioku-no-kirameki 準拠 ＋ 公開tRPC連動） */}
        <View style={styles.belowFoldWrapper}>
          <GuestLiveRankingSection isSplitLayout={isSplitLayout} />

          {/* セクション2: なぜ 𝕏 連携なのか？（絵札OGP実物プレビュー ＋ フォロワーが増える3ステップ） */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderLeft}>
                <Image
                  source={AVATAR_KONTA}
                  accessibilityLabel="こん太案内アイコン"
                  style={styles.sectionMascotAvatar}
                  contentFit="cover"
                />
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.sectionKickerText}>
                    𝕏 とのつながり
                  </Text>
                  <Text style={styles.sectionTitle}>
                    なぜ使うほど「同じ興味関心の 𝕏 フォロワー」が増えるのか？
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.xAdvantageGrid, isSplitLayout && styles.xAdvantageGridRow]}>
              <View style={[styles.xAdvantageCol, isSplitLayout && styles.xAdvantageColSplit]}>
                <OfudaShareCardPreview />
              </View>
              <View style={[styles.xAdvantageCol, isSplitLayout && styles.xAdvantageColSplit]}>
                {FOLLOWER_LOOP_STEPS.map((item) => (
                  <View key={item.step} style={styles.stepCard}>
                    <View style={styles.stepHeaderRow}>
                      <View style={styles.stepNumPill}>
                        <Text style={styles.stepNumText}>{item.step}</Text>
                      </View>
                    </View>
                    <Text style={styles.stepTitleText}>{item.title}</Text>
                    <Text style={styles.stepDescText}>{item.desc}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* セクション3: ゆっくり3姉妹の10秒ガイド（yukkuri-thread 掛け合い） */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderLeft}>
                <Image
                  source={AVATAR_TANUNE}
                  accessibilityLabel="たぬ姉案内アイコン"
                  style={styles.sectionMascotAvatar}
                  contentFit="cover"
                />
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.sectionKickerText}>
                    3人のかんたん案内
                  </Text>
                  <Text style={styles.sectionTitle}>
                    りんくたちが使い方を話します
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.yukkuriThreadWrap}>
              {YUKKURI_DIALOGUES.map((d) => (
                <View
                  key={d.speaker}
                  style={[
                    styles.yukkuriRow,
                    d.align === "right" && styles.yukkuriRowRight,
                  ]}
                >
                  <View style={styles.yukkuriSpeakerCol}>
                    <View
                      style={[
                        styles.yukkuriAvatarRing,
                        { borderColor: d.accentColor },
                      ]}
                    >
                      <Image
                        source={d.avatar}
                        accessibilityLabel={`${d.speaker}のアイコン`}
                        style={styles.yukkuriAvatarImg}
                        contentFit="cover"
                      />
                    </View>
                    <Text style={[styles.yukkuriSpeakerName, { color: d.accentColor }]}>
                      {d.speaker}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.yukkuriBubble,
                      {
                        backgroundColor: d.bgTint,
                      },
                    ]}
                  >
                    <Text style={styles.yukkuriRoleText}>{d.role}</Text>
                    <Text style={styles.yukkuriSpeechText}>{d.text}</Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.bottomCtaFooter}>
              {ctaSection}
              {appDownloadNode}
              {marketingLinkNode}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.kimitoBg,
    overflow: "hidden",
  },
  scrollView: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 16,
    justifyContent: "flex-start",
    gap: 20,
  },
  mobileContainer: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 12,
  },
  splitContainer: {
    width: "100%",
    maxWidth: 1240,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "stretch",
    gap: 20,
  },
  splitMapPane: {
    flex: 1.25,
    minWidth: 320,
    minHeight: 420,
    position: "relative",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    backgroundColor: palette.white,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  splitSidePane: {
    flex: 1,
    maxWidth: 460,
    minWidth: 300,
    backgroundColor: palette.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    paddingHorizontal: 24,
    paddingVertical: 22,
    justifyContent: "center",
    gap: 14,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  kickerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    marginBottom: 8,
  },
  kickerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.kimitoOrange,
  },
  kickerText: {
    color: palette.kimitoBlue,
    fontSize: 12,
    fontWeight: "800",
  },
  hero: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 2,
  },
  heroSplit: {
    alignItems: "flex-start",
    justifyContent: "center",
  },
  heroSub: {
    color: color.textSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    maxWidth: 380,
    marginTop: 6,
  },
  heroSubSplit: {
    color: color.textSecondary,
    fontSize: 14,
    textAlign: "left",
    lineHeight: 22,
    marginTop: 8,
  },
  previewWrap: {
    width: "100%",
    minHeight: 216,
    alignSelf: "center",
    position: "relative",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    backgroundColor: palette.white,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  xMiniStrip: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
  },
  xMiniAvatarStack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  xMiniAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.white,
  },
  xMiniTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  xMiniTitle: {
    color: palette.gray900,
    fontSize: 12,
    fontWeight: "800",
  },
  xMiniSub: {
    color: color.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  ctaNote: {
    color: color.textHint,
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
  },
  benefits: {
    width: "100%",
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: 8,
  },
  benefitsSplit: {
    marginTop: 2,
  },
  benefitItem: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minSize,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 2,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  benefitItemHover: {
    backgroundColor: "#EFF6FF",
  },
  benefitIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: palette.white,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  benefitText: {
    color: color.textPrimary,
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
  },
  benefitSubText: {
    color: color.textMuted,
    fontSize: 12,
    fontWeight: "500",
    textAlign: "center",
  },
  ctaBlock: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  ctaBlockSplit: {
    maxWidth: "100%",
  },
  marketingLink: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginBottom: 4,
    // 実測 174x36px で HIG 下限を割っていた（2026-08-19 本番実測・375px幅）。
    minHeight: 44,
    justifyContent: "center",
  },
  marketingLinkSplit: {
    alignSelf: "center",
    marginBottom: 0,
  },
  marketingLinkText: {
    color: color.textHint,
    fontSize: 13,
    textDecorationLine: "underline",
  },
  belowFoldWrapper: {
    width: "100%",
    maxWidth: 1240,
    alignSelf: "center",
    gap: 20,
  },
  sectionCard: {
    width: "100%",
    backgroundColor: palette.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    paddingHorizontal: 22,
    paddingVertical: 22,
    gap: 16,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  sectionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 220,
  },
  sectionMascotAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F1F5F9",
    flexShrink: 0,
  },
  sectionTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sectionKickerRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  sectionKickerText: {
    color: color.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  liveCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
  },
  liveCountPillText: {
    color: palette.gray900,
    fontSize: 12,
    fontWeight: "700",
  },
  sectionTitle: {
    color: color.textPrimary,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
    lineHeight: 25,
  },
  sectionLeadText: {
    color: color.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  sectionActionBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  sectionActionBtnText: {
    color: palette.gray900,
    fontSize: 12,
    fontWeight: "800",
  },
  travelerTilesGrid: {
    width: "100%",
    gap: 12,
  },
  travelerTilesGridRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  travelerTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    gap: 10,
    justifyContent: "space-between",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  travelerTileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  travelerAvatarWrap: {
    width: 52,
    height: 52,
    position: "relative",
    flexShrink: 0,
  },
  travelerAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: palette.white,
    backgroundColor: palette.white,
  },
  rankBadgeGold: {
    backgroundColor: palette.gray900,
  },
  rankBadgeSilver: {
    backgroundColor: palette.kimitoBlue,
  },
  rankBadgeBronze: {
    backgroundColor: "#475569",
  },
  travelerMetaCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  travelerNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  travelerName: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "800",
    flex: 1,
  },
  travelerPrefBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: palette.white,
    flexShrink: 0,
  },
  travelerPrefBadgeText: {
    color: palette.gray900,
    fontSize: 12,
    fontWeight: "700",
  },
  travelerHandle: {
    color: color.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  travelerCategory: {
    color: palette.kimitoBlue,
    fontSize: 12,
    fontWeight: "700",
  },
  travelerQuoteBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: palette.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  travelerQuoteText: {
    color: color.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
  rankColumnsWrap: {
    width: "100%",
    gap: 12,
  },
  rankColCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  rankColHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 6,
  },
  rankColTitle: {
    color: color.textPrimary,
    fontSize: 13,
    fontWeight: "800",
  },
  rankRowItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: palette.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rankRowPressable: {
    minHeight: 44,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  rankNumCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rankNumText: {
    color: palette.white,
    fontSize: 12,
    fontWeight: "800",
  },
  rankRowBody: {
    flex: 1,
    minWidth: 0,
  },
  rankRowName: {
    color: color.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  rankRowSub: {
    color: color.textMuted,
    fontSize: 12,
    fontWeight: "500",
  },
  rankRowVal: {
    color: palette.gray900,
    fontSize: 13,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    flexShrink: 0,
  },
  xAdvantageGrid: {
    width: "100%",
    gap: 16,
  },
  xAdvantageGridRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  xAdvantageCol: {
    minWidth: 0,
    gap: 10,
  },
  /* 横2列のときだけ幅を分け合う。縦積み（スマホ）で flex:1 を付けると高さが潰れ、手順カードが外枠からはみ出していた */
  xAdvantageColSplit: {
    flex: 1,
  },
  ofudaCard: {
    flex: 1,
    backgroundColor: "#0B1528",
    borderRadius: 16,
    overflow: "hidden",
    justifyContent: "space-between",
  },
  ofudaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#0F1E38",
    gap: 8,
  },
  ofudaBrandBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  ofudaBrandBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  ofudaDomainText: {
    color: "#CBD5E1",
    fontSize: 12,
    fontWeight: "600",
  },
  ofudaMapStage: {
    width: "100%",
    height: 168,
    position: "relative",
    backgroundColor: "#081226",
    alignItems: "center",
    justifyContent: "center",
  },
  ofudaPinOverlay: {
    position: "absolute",
    top: 12,
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  ofudaSpeechBubble: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  ofudaSpeechText: {
    color: palette.gray900,
    fontSize: 13,
    fontWeight: "800",
  },
  ofudaAvatarRing: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  ofudaAvatarImg: {
    width: 52,
    height: 52,
  },
  ofudaHandlePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.85)",
  },
  ofudaHandlePillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  ofudaBottomCaption: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#0F1E38",
    gap: 4,
  },
  ofudaBottomTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  ofudaBottomSub: {
    color: "#E2E8F0",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
  },
  stepCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 5,
  },
  stepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  stepNumPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.kimitoBlue,
  },
  stepNumText: {
    color: palette.white,
    fontSize: 12,
    fontWeight: "800",
  },
  stepTitleText: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "800",
  },
  stepDescText: {
    color: color.textSecondary,
    fontSize: 12,
    lineHeight: 19,
    fontWeight: "500",
  },
  yukkuriThreadWrap: {
    width: "100%",
    gap: 12,
  },
  yukkuriRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  yukkuriRowRight: {
    flexDirection: "row-reverse",
  },
  yukkuriSpeakerCol: {
    width: 58,
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  yukkuriAvatarRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    backgroundColor: "#F8FAFC",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  yukkuriAvatarImg: {
    width: 44,
    height: 44,
  },
  yukkuriSpeakerName: {
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  yukkuriBubble: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
  },
  yukkuriRoleText: {
    color: color.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  yukkuriSpeechText: {
    color: color.textPrimary,
    fontSize: 13,
    lineHeight: 21,
    fontWeight: "600",
  },
  bottomCtaFooter: {
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    alignItems: "center",
    gap: 6,
  },
});
