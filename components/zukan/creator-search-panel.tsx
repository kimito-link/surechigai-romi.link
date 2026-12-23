/**
 * さがす画面の「人をさがす」（2026-12-10 りんくさん「IDで検索できたり検索要素もあっていいかも」
 * 「都道府県MAPだけじゃなく」）。
 *
 * ★日本地図の上に置く。それまでは県を押すまで人が1人も見えず、
 *   「ぱっと見て分からない機能は無いのと同じ」（2026-12-02）になっていた。
 * ★検索欄は1つだけ。X の ID（@なしでも可）・名前・市区町村のどれでも当たる。
 * ★属性チップは固定語彙（modules/encounter/core/category.ts）。自由入力のタグは作らない。
 * ★未ログインでも使える（API は publicProcedure）。出す人の条件は県別一覧と同じ。
 */
import { useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { useKimitoPages } from "@/hooks/use-kimito-pages";
import { navigate } from "@/lib/navigation";
import { formatRelativeJa } from "@/lib/date-utils";
import { PrefectureCreatorCard } from "@/components/molecules/prefecture-creator-card";
import { CATEGORY_IDS, CATEGORY_LABELS, type CategoryId } from "@/modules/encounter/core/category";
import {
  CREATOR_SEARCH_MAX_QUERY,
  normalizeCreatorSearchQuery,
} from "@/modules/encounter/core/creator-search";
import { color } from "@/theme/tokens";

/** 最初に出す人数。残りは「ほか N 人」で開く（地図が下に押し出されすぎないように） */
const INITIAL_VISIBLE = 6;
const COMPACT_VISIBLE = 3;
const DEBOUNCE_MS = 300;

type Props = {
  /** 地図の上に置くとき（未ログイン画面）。最初に出す人数を減らし、地図を押し下げすぎない */
  compact?: boolean;
  /** 閲覧者の属性（一致したチップを強調する）。未ログインなら undefined */
  viewerCategories?: readonly string[];
};

export function CreatorSearchPanel({ viewerCategories, compact = false }: Props) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery(normalizeCreatorSearchQuery(text) ?? ""), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    setExpanded(false);
  }, [query, category]);

  const { data, isFetching, isError } = trpc.zukan.searchCreators.useQuery(
    { query: query || undefined, category: category ?? undefined },
    { staleTime: 60_000, placeholderData: (prev) => prev },
  );

  const creators = data?.creators ?? [];
  const visible = expanded ? creators : creators.slice(0, compact ? COMPACT_VISIBLE : INITIAL_VISIBLE);
  const hidden = creators.length - visible.length;
  // 人の札の行き先（kimito.link の公開ページがあるか）を出す人でまとめて1回聞く。
  const visibleHandles = useMemo(() => visible.map((c) => c.twitterHandle), [visible]);
  const kimitoPageOf = useKimitoPages(visibleHandles);
  const isFiltered = query !== "" || category !== null;

  const heading = useMemo(() => {
    if (!isFiltered) {
      const days = data?.recentWindowDays;
      return days && days > 1 ? `直近${days}日に足あとを残した人` : "直近24時間に足あとを残した人";
    }
    if (isFetching && !data) return "さがしています…";
    return `${creators.length}${creators.length >= 30 ? "+" : ""} 人`;
  }, [isFiltered, isFetching, data, creators.length]);

  // 人を押すと足あと（地図と一覧）が開くことを一言で伝える。聖地巡礼の入口（2026-12-10 会議）
  const hint = creators.length > 0 ? "押すと、その人の足あとを地図でたどれます" : null;

  return (
    <View style={styles.wrap} testID="zukan-creator-search">
      <Text style={styles.title}>人をさがす</Text>

      <View style={styles.inputRow}>
        <MaterialIcons name="search" size={20} color={color.textMuted} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="X の ID・名前・市区町村"
          placeholderTextColor={color.textHint}
          style={styles.input}
          maxLength={CREATOR_SEARCH_MAX_QUERY}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="X の ID・名前・市区町村で人をさがす"
          testID="zukan-creator-search-input"
        />
        {text !== "" ? (
          <Pressable
            onPress={() => setText("")}
            accessibilityRole="button"
            accessibilityLabel="検索語を消す"
            hitSlop={8}
          >
            <MaterialIcons name="close" size={20} color={color.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chipRow}>
        {CATEGORY_IDS.map((id) => {
          const on = category === id;
          return (
            <Pressable
              key={id}
              onPress={() => setCategory(on ? null : id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`属性「${CATEGORY_LABELS[id]}」で絞り込む`}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{CATEGORY_LABELS[id]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.resultHeading}>{heading}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}

      {isError ? (
        <Text style={styles.emptyText}>読み込めませんでした。時間をおいて開き直してください</Text>
      ) : creators.length === 0 && !isFetching ? (
        <Text style={styles.emptyText}>
          {query !== ""
            ? `「${query}」に当たる人はいません。X の ID は @ なしでも探せます`
            : isFiltered
              ? "この属性の人はまだいません"
              : "直近30日に足あとを残した人はまだいません。下の地図から都道府県ごとに見られます"}
        </Text>
      ) : (
        <View style={styles.list}>
          {visible.map((c) => (
            <PrefectureCreatorCard
              key={c.userId}
              creator={c}
              onPress={(slug) => navigate.toPublicTrail(slug)}
              viewerCategories={viewerCategories}
              hasKimitoPage={kimitoPageOf(c.twitterHandle)}
              stayedText={
                c.matchedPlace
                  ? `${c.matchedPlace}に足あと・最後の記録 ${formatRelativeJa(c.lastStayedAt)}`
                  : `${c.lastPlace ?? "最後の足あと"}・${formatRelativeJa(c.lastStayedAt)}`
              }
            />
          ))}
          {hidden > 0 ? (
            <Pressable
              onPress={() => setExpanded(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
            >
              <Text style={styles.moreText}>ほか {hidden} 人を見る</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    // ゲスト画面の heroExtra は alignItems:center なので、伸ばさないと入力欄が縮んではみ出す
    alignSelf: "stretch",
    width: "100%",
    marginBottom: 20,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: color.textPrimary,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.accentPrimary,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: color.textPrimary,
    paddingVertical: 10,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.accentIndigo + "55",
    backgroundColor: color.surface,
  },
  chipOn: {
    backgroundColor: color.accentPrimary,
    borderColor: color.accentPrimary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: color.accentPrimary,
  },
  chipTextOn: {
    color: color.textOnAccent,
  },
  resultHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: color.textSecondary,
    marginTop: 14,
    marginBottom: 6,
  },
  hint: {
    fontSize: 12,
    color: color.textMuted,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: color.textMuted,
    lineHeight: 20,
  },
  list: {
    gap: 8,
  },
  moreButton: {
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.accentPrimary,
  },
  moreText: {
    fontSize: 14,
    fontWeight: "700",
    color: color.accentPrimary,
  },
  pressed: {
    opacity: 0.7,
  },
});

/**
 * 未ログインのさがす画面用。認証プロバイダ chunk の解決待ちの間は tRPC Provider が無いので、
 * useTrpcReady() が true になるまで描かない（/u/[slug] と同じ理由）。
 */
export function GuestCreatorSearchPanel() {
  const trpcReady = useTrpcReady();
  if (!trpcReady) return null;
  return <CreatorSearchPanel compact />;
}
