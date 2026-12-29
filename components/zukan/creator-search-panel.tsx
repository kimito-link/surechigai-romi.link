/**
 * さがす画面の「人をさがす」（2026-12-10 りんくさん「IDで検索できたり検索要素もあっていいかも」
 * 「都道府県MAPだけじゃなく」）。
 *
 * ★日本地図の上に置く。それまでは県を押すまで人が1人も見えず、
 *   「ぱっと見て分からない機能は無いのと同じ」（2026-12-02）になっていた。
 * ★検索欄は1つだけ。X の ID（@なしでも可）・名前・市区町村のどれでも当たる。
 * ★属性チップは固定語彙（modules/encounter/core/category.ts）。自由入力のタグは作らない。
 * ★未ログインでも使える（API は publicProcedure）。出す人の条件は県別一覧と同じ。
 * ★2026-12-26: X 風の候補（打つ前は最近の検索、打つと写真・表示名・@ID）。
 *   履歴は端末のみ。候補は無料の出どころ（覚えている @ID・kimito 登録者）。有料 Search は使わない。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { navigate } from "@/lib/navigation";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { formatRelativeJa } from "@/lib/date-utils";
import { CreatorAvatar } from "@/components/molecules/creator-avatar";
import { FollowersChip } from "@/components/molecules/followers-chip";
import { PrefectureCreatorCard } from "@/components/molecules/prefecture-creator-card";
import { CATEGORY_IDS, CATEGORY_LABELS, type CategoryId } from "@/modules/encounter/core/category";
import {
  CREATOR_SEARCH_MAX_QUERY,
  normalizeCreatorSearchQuery,
} from "@/modules/encounter/core/creator-search";
import { ACCOUNT_SUGGEST_MIN_QUERY } from "@/modules/encounter/core/account-suggest";
import {
  clearRecentSearchHistory,
  loadRecentPeople,
  loadRecentQueries,
  rememberRecentPerson,
  rememberRecentQuery,
  type RecentXPerson,
  type RecentXQuery,
} from "@/lib/x-account-search-history";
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

type AccountPick = {
  id: string;
  name: string;
  username: string;
  profileImage: string;
  followersCount?: number;
  shareSlug?: string | null;
  kimitoProfileUrl?: string | null;
};

export function CreatorSearchPanel({ viewerCategories, compact = false }: Props) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
  }, []);
  const [recentPeople, setRecentPeople] = useState<RecentXPerson[]>([]);
  const [recentQueries, setRecentQueries] = useState<RecentXQuery[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setQuery(normalizeCreatorSearchQuery(text) ?? ""), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    setExpanded(false);
  }, [query, category]);

  useEffect(() => {
    void (async () => {
      setRecentPeople(await loadRecentPeople());
      setRecentQueries(await loadRecentQueries());
    })();
  }, []);

  const { data, isFetching, isError } = trpc.zukan.searchCreators.useQuery(
    { query: query || undefined, category: category ?? undefined },
    { staleTime: 60_000, placeholderData: (prev) => prev },
  );

  const suggestQuery = query.length >= ACCOUNT_SUGGEST_MIN_QUERY ? query : "";
  const {
    data: suggestData,
    isFetching: suggestFetching,
    isError: suggestError,
  } = trpc.zukan.suggestAccounts.useQuery(
    { query: suggestQuery },
    { enabled: suggestQuery.length >= ACCOUNT_SUGGEST_MIN_QUERY, staleTime: 30_000 },
  );

  const creators = data?.creators ?? [];
  const candidates = suggestData?.candidates ?? [];
  const visible = expanded ? creators : creators.slice(0, compact ? COMPACT_VISIBLE : INITIAL_VISIBLE);
  const hidden = creators.length - visible.length;
  const isFiltered = query !== "" || category !== null;
  const showRecents = focused && text.trim().length === 0;
  const showCandidates = query.length >= ACCOUNT_SUGGEST_MIN_QUERY;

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

  const utils = trpc.useUtils();

  const openPerson = useCallback(async (
    person: AccountPick,
    alsoQuery?: string,
    options?: { recent?: boolean },
  ) => {
    const people = await rememberRecentPerson({
      id: person.id,
      name: person.name,
      username: person.username,
      profileImage: person.profileImage,
      followersCount: person.followersCount,
      shareSlug: person.shareSlug,
      kimitoProfileUrl: person.kimitoProfileUrl,
    });
    setRecentPeople(people);
    if (alsoQuery?.trim()) {
      setRecentQueries(await rememberRecentQuery(alsoQuery));
    } else if (text.trim()) {
      setRecentQueries(await rememberRecentQuery(text));
    }

    if (options?.recent) {
      // 最近見た人は、端末に覚えた shareSlug をそのまま使わない。サーバーでいまも公開の足あとかを確かめ、
      // 公開なら足あとページへ、そうでなければ kimito.link のプロフィールへ進む。
      try {
        const trail = await utils.zukan.recentPersonTrail.fetch({
          username: person.username,
          shareSlug: person.shareSlug ?? null,
        });
        if (trail.shareSlug) {
          navigate.toPublicTrail(trail.shareSlug);
          return;
        }
      } catch {
        // 確かめられなかったときは、古い行き先を開かずに下の進み方にする
      }
    } else if (person.shareSlug) {
      navigate.toPublicTrail(person.shareSlug);
      return;
    }
    if (person.kimitoProfileUrl) {
      await openExternalUrl(person.kimitoProfileUrl);
      return;
    }
    setText(person.username.startsWith("@") ? person.username : `@${person.username}`);
  }, [text]);

  const onRecentQueryPress = useCallback(async (q: string) => {
    setText(q);
    setRecentQueries(await rememberRecentQuery(q));
  }, []);

  const onClearHistory = useCallback(async () => {
    await clearRecentSearchHistory();
    setRecentPeople([]);
    setRecentQueries([]);
  }, []);

  // 「足あとを見る」でも、アイコン・名前・@ID でも、押した人を「最近見た人」に覚える
  const rememberCreator = useCallback(
    async (creator: (typeof creators)[number]) => {
      if (!creator.twitterHandle) return;
      await rememberRecentPerson({
        id: String(creator.userId),
        name: creator.displayName,
        username: creator.twitterHandle,
        profileImage: creator.profileImage ?? "",
        followersCount: creator.followersCount ?? undefined,
        shareSlug: creator.shareSlug,
        kimitoProfileUrl: creator.kimitoProfileUrl,
      });
      setRecentPeople(await loadRecentPeople());
      if (text.trim()) setRecentQueries(await rememberRecentQuery(text));
    },
    [text],
  );

  const onCreatorPress = useCallback(
    async (slug: string, creator: (typeof creators)[number]) => {
      await rememberCreator(creator);
      navigate.toPublicTrail(slug);
    },
    [rememberCreator],
  );

  return (
    <View style={styles.wrap} testID="zukan-creator-search">
      <Text style={styles.title}>人をさがす</Text>

      <View style={styles.inputRow}>
        <MaterialIcons name="search" size={20} color={color.textMuted} />
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => {
            if (blurTimerRef.current) {
              clearTimeout(blurTimerRef.current);
              blurTimerRef.current = null;
            }
            setFocused(true);
          }}
          onBlur={() => {
            // 候補・最近のタップを先に処理できるように少し待つ
            if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
            blurTimerRef.current = setTimeout(() => {
              blurTimerRef.current = null;
              setFocused(false);
            }, 180);
          }}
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
            style={styles.iconHit}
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

      {showRecents && (recentPeople.length > 0 || recentQueries.length > 0) ? (
        <View style={styles.recentsBox} testID="zukan-creator-search-recents">
          <View style={styles.recentsHeader}>
            <Text style={styles.recentsTitle}>最近の検索</Text>
            <Pressable
              onPress={() => void onClearHistory()}
              accessibilityRole="button"
              accessibilityLabel="最近の検索を消す"
              hitSlop={8}
              style={styles.iconHit}
              testID="zukan-creator-search-clear"
            >
              <MaterialIcons name="close" size={20} color={color.textMuted} />
            </Pressable>
          </View>

          {recentPeople.length > 0 ? (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.peopleRow}
            >
              {recentPeople.map((p) => (
                <Pressable
                  key={p.username.toLowerCase()}
                  onPress={() => void openPerson(p, undefined, { recent: true })}
                  style={styles.personChip}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name} @${p.username} ${followersText(p.followersCount)}`}
                >
                  <CreatorAvatar
                    src={p.profileImage || null}
                    alt={p.name}
                    fallbackInitial={p.name.slice(0, 1) || "?"}
                    size={52}
                    twitterHandle={p.username}
                    recyclingKey={`recent-${p.username}`}
                  />
                  <Text style={styles.personName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.personHandle} numberOfLines={1}>
                    @{p.username}
                  </Text>
                  <PersonFollowers count={p.followersCount} centered />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {recentQueries.map((q) => (
            <Pressable
              key={q.text.toLowerCase()}
              onPress={() => void onRecentQueryPress(q.text)}
              style={styles.queryRow}
              accessibilityRole="button"
            >
              <Text style={styles.queryText} numberOfLines={1}>
                {q.text}
              </Text>
              <MaterialIcons name="north-west" size={18} color={color.accentPrimary} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {showCandidates && suggestFetching && candidates.length === 0 ? (
        <View style={styles.rowHint}>
          <ActivityIndicator size="small" color={color.accentPrimary} />
          <Text style={styles.hintText}>候補を探しています…</Text>
        </View>
      ) : null}
      {showCandidates &&
      (suggestError || suggestData?.kimitoUnavailable) &&
      !suggestFetching &&
      candidates.length === 0 ? (
        <Text style={styles.hintText}>候補を読み込めませんでした</Text>
      ) : null}

      {showCandidates && candidates.length > 0 ? (
        <View style={styles.candidatesBox} testID="zukan-creator-search-candidates">
          {candidates.map((c) => (
            <Pressable
              key={c.username.toLowerCase()}
              onPress={() =>
                void openPerson(
                  {
                    id: c.id,
                    name: c.name,
                    username: c.username,
                    profileImage: c.profileImage,
                    followersCount: c.followersCount,
                    shareSlug: c.shareSlug,
                    kimitoProfileUrl: c.kimitoProfileUrl,
                  },
                  text,
                )
              }
              style={styles.candidateRow}
              accessibilityRole="button"
              accessibilityLabel={`${c.name} @${c.username} ${followersText(c.followersCount)}`}
            >
              <CreatorAvatar
                src={c.profileImage || null}
                alt={c.name}
                fallbackInitial={c.name.slice(0, 1) || "?"}
                size={40}
                twitterHandle={c.username}
                recyclingKey={`suggest-${c.username}`}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.candidateName} numberOfLines={1}>
                  {c.name}
                </Text>
                <View style={styles.candidateMeta}>
                  <Text style={[styles.candidateHandle, styles.candidateHandleShrink]} numberOfLines={1}>
                    @{c.username}
                  </Text>
                  <PersonFollowers count={c.followersCount} />
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.resultHeading}>{heading}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}

      {isError ? (
        <Text style={styles.emptyText}>読み込めませんでした。時間をおいて開き直してください</Text>
      ) : creators.length === 0 && isFetching ? (
        // 読み込み中は見出しの下を空けたままにしない（2026-12-29 実機で空白に見えた）
        <View style={styles.rowHint} testID="zukan-creator-search-loading">
          <ActivityIndicator size="small" color={color.accentPrimary} />
          <Text style={styles.hintText}>足あとを残した人を読み込んでいます…</Text>
        </View>
      ) : creators.length === 0 ? (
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
              onPress={(slug) => void onCreatorPress(slug, c)}
              onPersonPress={() => void rememberCreator(c)}
              viewerCategories={viewerCategories}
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

/** 数が無いときは数字を作らず「フォロワー未取得」（components/molecules/person-identity.tsx と同じ決まり） */
function followersText(count: number | null | undefined): string {
  return typeof count === "number" && count > 0
    ? `フォロワー ${count.toLocaleString("ja-JP")}`
    : "フォロワー未取得";
}

function PersonFollowers({ count, centered = false }: { count?: number | null; centered?: boolean }) {
  if (typeof count === "number" && count > 0) {
    return <FollowersChip count={count} compact style={centered ? styles.personFollowersChip : styles.candidateFollowersChip} />;
  }
  return (
    <Text style={centered ? styles.personFollowersMissing : styles.candidateFollowersMissing} numberOfLines={1}>
      フォロワー未取得
    </Text>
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
  iconHit: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    justifyContent: "center",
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
    justifyContent: "center",
    minHeight: 44,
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
  rowHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  hintText: {
    color: color.textSecondary,
    fontSize: 13,
  },
  recentsBox: {
    backgroundColor: color.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.border,
    paddingVertical: 8,
    marginTop: 12,
  },
  recentsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  recentsTitle: {
    color: color.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  peopleRow: {
    paddingHorizontal: 8,
    gap: 10,
    paddingBottom: 8,
  },
  personChip: {
    width: 96,
    alignItems: "center",
  },
  personName: {
    color: color.textPrimary,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    width: "100%",
    marginTop: 4,
  },
  personHandle: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
    width: "100%",
  },
  personFollowersChip: {
    alignSelf: "center",
    marginTop: 3,
    paddingHorizontal: 6,
  },
  personFollowersMissing: {
    color: color.textMuted,
    fontSize: 12,
    textAlign: "center",
    width: "100%",
    marginTop: 3,
  },
  candidateMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 8,
    rowGap: 2,
    marginTop: 2,
  },
  candidateHandleShrink: {
    marginTop: 0,
    flexShrink: 1,
  },
  candidateFollowersChip: {
    paddingHorizontal: 8,
  },
  candidateFollowersMissing: {
    color: color.textMuted,
    fontSize: 12,
  },
  queryRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  queryText: {
    flex: 1,
    color: color.textPrimary,
    fontSize: 14,
  },
  candidatesBox: {
    backgroundColor: color.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.border,
    marginTop: 12,
    overflow: "hidden",
  },
  candidateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  candidateName: {
    color: color.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  candidateHandle: {
    color: color.textMuted,
    fontSize: 13,
    marginTop: 2,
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
