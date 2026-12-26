/**
 * ゲスト向け「みんなの現在地」ヒーロー表示。
 * ZukanGuestPreview(架空モック)を廃止し、認証済みと同じ JapanBlockMap + 実データで置き換える。
 * defer境界対策は NavLivePrefecturePanel と完全同型（useTrpcReady ゲート必須。
 * enabled:false では "Unable to find tRPC Context" を防げない）。
 *
 * 地図の幅は onLayout（ResizeObserverベース）での自己計測をやめ、呼び出し元
 * (OneTapGuestShell)がヒーロー地図ペインの実幅を計算で求めて availableWidth として
 * 渡す設計にしている。Suspense境界を挟む構成で onLayout が一度も発火しないことが
 * 実機検証で判明したため（2026-07-20、デスクトップで地図がウィンドウ幅基準の
 * サイズ(≈991px)のまま464px幅のペインからはみ出しoverflow:hiddenで見切れる不具合）。
 */
import { View, Text, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { trpc } from "@/lib/trpc";
import { navigate } from "@/lib/navigation";
import { LazyJapanBlockMap } from "@/lib/lazy-heavy-components";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { prefectureShortLabel } from "@/modules/encounter/core/prefecture-labels";
import { color, palette } from "@/theme/tokens";
import { PREF_CELL_TONES } from "@/components/organisms/japan-block-map-tones";

const AVATAR_RINKU = require("@/assets/images/characters/link/link-yukkuri-smile-mouth-open.png");
const AVATAR_KONTA = require("@/assets/images/characters/konta/kitsune-yukkuri-smile-mouth-open.png");
const AVATAR_TANUNE = require("@/assets/images/characters/tanunee/tanuki-yukkuri-smile-mouth-open.png");

const EMPTY_SET: Set<string> = new Set();
/**
 * 地図の上限キャップ。avail=min(availableWidth-24, HERO_MAX_MAP_WIDTH)の上限側なので、
 * 「上げれば地図が大きくなる」わけではない(現行のペイン幅ではavailableWidth側が常に
 * ボトルネックで無関係)。760は「超ワイド画面での間延び防止」と「13行の地図高さ729pxが
 * 1080pディスプレイの実効ビューポート内に収まる」ことを目的にした縮小方向の調整
 * (旧1040では1920px幅でcellSize71px・地図高さ989pxとなりCTA等が画面外に押し出されていた)。
 * 詳細はdocs/zukan-map-larger-DESIGN.md参照。
 */
const HERO_MAX_MAP_WIDTH = 760;
const TOP_CHIPS_COUNT = 5;

type ZukanGuestLiveProps = {
  /** ヒーロー地図ペインの実幅（OneTapGuestShellのrender propから渡される） */
  availableWidth?: number;
  /**
   * 見出しと追加要素が地図の「上」に積まれている配置か（OneTapGuestShell の layout.stacked）。
   * true なら、見出しを避けるために空けていた上の余白(72px)は不要。
   */
  stacked?: boolean;
};

/** 見出しが地図の上に重なる配置のとき、見出しを避けるために空ける上の余白。 */
const OVERLAY_TOP_INSET = 72;
const STACKED_TOP_INSET = 12;

/**
 * 地図の左右に残す余白の合計。
 * ★2026-11-13: availableWidth を渡すと computeMapLayout は「余白は引き済み」とみなすため、
 *   ペイン幅そのものを渡すと地図が画面幅ぴったり＋セルの枠ぶんはみ出し、iPhone 幅で
 *   左端の「長崎」や右端の「北海道」が欠けていた（393px 幅の実画面で確認）。ここで引いて渡す。
 */
const MAP_SIDE_GUTTER_TOTAL = 24;

export function ZukanGuestLive({ availableWidth: paneWidth, stacked = false }: ZukanGuestLiveProps) {
  const availableWidth =
    paneWidth != null ? Math.max(0, paneWidth - MAP_SIDE_GUTTER_TOTAL) : undefined;
  const trpcReady = useTrpcReady();
  if (!trpcReady) return <ZukanGuestLiveShell availableWidth={availableWidth} stacked={stacked} />;
  return <ZukanGuestLiveInner availableWidth={availableWidth} stacked={stacked} />;
}

function ZukanGuestLiveShell({ availableWidth, stacked = false }: ZukanGuestLiveProps) {
  return (
    <View style={[styles.root, { paddingTop: stacked ? STACKED_TOP_INSET : OVERLAY_TOP_INSET }]}>
      <View style={styles.liveRow}>
        <View style={styles.avatarStack}>
          <Image
            source={AVATAR_RINKU}
            accessibilityLabel="りんく"
            style={styles.miniAvatar}
            contentFit="cover"
          />
          <Image
            source={AVATAR_KONTA}
            accessibilityLabel="こん太"
            style={styles.miniAvatar}
            contentFit="cover"
          />
          <Image
            source={AVATAR_TANUNE}
            accessibilityLabel="たぬ姉"
            style={styles.miniAvatar}
            contentFit="cover"
          />
        </View>
        <Text style={styles.liveText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          県をタップして同じ趣味の 𝕏 旅人を探そう
        </Text>
      </View>
      <View style={styles.mapWrap}>
        <LazyJapanBlockMap
          visitedPrefSet={EMPTY_SET}
          encounteredPrefSet={EMPTY_SET}
          onPressPrefecture={() => {}}
          availableWidth={availableWidth}
          maxMapWidth={HERO_MAX_MAP_WIDTH}
        />
      </View>
      <View style={styles.chipRowPlaceholder} />
    </View>
  );
}

function ZukanGuestLiveInner({ availableWidth, stacked = false }: ZukanGuestLiveProps) {
  const { data } = trpc.zukan.activePrefectures.useQuery(undefined, {
    retry: 1,
    staleTime: 60_000,
  });

  // これまでに誰かが来た県も薄く塗る（県のページに人がいるのに図が白い、を無くす。2026-12-26）
  const { data: visitedData } = trpc.zukan.visitedPrefectures.useQuery(undefined, {
    retry: 1,
    // サーバーは1回に新しく聞く人数に上限があり、残りは次の呼び出しで埋まるので短めに取り直す
    staleTime: 60_000,
  });
  const visitedByAnyonePrefSet = new Set((visitedData?.prefectures ?? []).map((row) => row.prefecture));

  const prefectures = data?.prefectures ?? [];
  const totalPeople = data?.totalPeople ?? 0;
  const activePrefSet = new Set(prefectures.map((row) => row.prefecture));
  const activeCountMap = Object.fromEntries(
    prefectures.map((row) => [row.prefecture, row.peopleCount]),
  );
  const topChips = [...prefectures]
    .sort((a, b) => b.peopleCount - a.peopleCount)
    .slice(0, TOP_CHIPS_COUNT);

  return (
    <View style={[styles.root, { paddingTop: stacked ? STACKED_TOP_INSET : OVERLAY_TOP_INSET }]}>
      {/* 公開中の人数と色の意味を1行に（PC で地図の下が見切れないように、縦に積まない） */}
      <View style={styles.headRow}>
        <View style={styles.liveRow}>
          <View style={styles.avatarStack}>
            <Image
              source={AVATAR_RINKU}
              accessibilityLabel="りんく"
              style={styles.miniAvatar}
              contentFit="cover"
            />
            <Image
              source={AVATAR_KONTA}
              accessibilityLabel="こん太"
              style={styles.miniAvatar}
              contentFit="cover"
            />
            <Image
              source={AVATAR_TANUNE}
              accessibilityLabel="たぬ姉"
              style={styles.miniAvatar}
              contentFit="cover"
            />
          </View>
          <Text style={styles.liveText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {totalPeople > 0
              ? `いま ${totalPeople} 人の 𝕏 旅人が現在地を公開中`
              : "県をタップして同じ趣味の 𝕏 旅人を探そう"}
          </Text>
        </View>
        {/* 色の意味（ゲストの図も「これまでに誰か来た」県を塗るため。2026-12-26 別AIレビュー） */}
        <View style={styles.legendRow}>
          {(
            [
              ["activeNow", "いま公開中"],
              ["visitedByAnyone", "これまでに誰か来た"],
            ] as const
          ).map(([key, label]) => (
            <View key={key} style={styles.legendItem}>
              <View
                style={[
                  styles.legendSwatch,
                  { backgroundColor: PREF_CELL_TONES[key].bg, borderColor: PREF_CELL_TONES[key].border },
                ]}
              />
              <Text style={styles.legendText}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.mapWrap}>
        <LazyJapanBlockMap
          visitedPrefSet={EMPTY_SET}
          encounteredPrefSet={EMPTY_SET}
          activePrefSet={activePrefSet}
          visitedByAnyonePrefSet={visitedByAnyonePrefSet}
          encounterCountMap={activeCountMap}
          onPressPrefecture={(pref) => navigate.toZukanPrefecture(pref)}
          availableWidth={availableWidth}
          maxMapWidth={HERO_MAX_MAP_WIDTH}
        />
      </View>

      {topChips.length > 0 ? (
        <View style={styles.chipRow}>
          {topChips.map((row) => (
            <View key={row.prefecture} style={styles.chip}>
              <Text style={styles.chipText}>
                {prefectureShortLabel(row.prefecture)} {row.peopleCount}人
              </Text>
              {row.liveCount > 0 ? <View style={styles.liveDot} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.chipRowPlaceholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
    gap: 8,
    /* paddingTop は配置に応じて、コンポーネント側で上書きする（OVERLAY_TOP_INSET / STACKED_TOP_INSET） */
    paddingBottom: 76,
  },
  liveRow: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: "94%",
  },
  avatarStack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    flexShrink: 0,
  },
  miniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  liveText: {
    color: color.textPrimary,
    fontSize: 12,
    fontWeight: "800",
    flexShrink: 1,
  },
  mapWrap: {
    width: "100%",
    alignItems: "center",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
    minHeight: 28,
  },
  chipRowPlaceholder: {
    minHeight: 28,
  },
  headRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    columnGap: 12,
    rowGap: 4,
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
    borderWidth: 1,
  },
  legendText: {
    color: palette.kimitoInkMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.88)",
    borderWidth: 1,
    borderColor: palette.kimitoBorderSoft,
  },
  chipText: {
    color: color.textPrimary,
    fontSize: 12,
    fontWeight: "800",
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.kimitoOrange,
  },
});
