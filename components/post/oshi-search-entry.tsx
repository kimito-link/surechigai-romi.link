/**
 * ホームの「推しの足あとを探す」（2026-12-22）。
 *
 * ★人をさがす機能はさがす画面の中にしか無く、ホームから見えなかった
 *   （「ぱっと見て分からない機能は無いのと同じ」2026-12-02）。ホームに検索欄を1つだけ置く。
 * ★打った瞬間には探さない。「探す」を押したとき（Enter 含む）だけ zukan.searchCreators を引き、
 *   ホームを開いただけで一覧が並んで地図やログインボタンを押し下げないようにする。
 * ★未ログインでも使える（searchCreators / /u/<slug> の getTrailBySlug は publicProcedure）。
 * ★計測: 検索を実行するたびに funnel の creator_search（entry=home）を1件。同じ語の連打は数えない。
 * ゲスト・ログイン後どちらのホームにも、このファイルを差し込むだけで置ける（自己完結）。
 */
import { useRef, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { trpc } from "@/lib/trpc";
import { useTrpcReady } from "@/lib/trpc-ready-context";
import { navigate } from "@/lib/navigation";
import { formatRelativeJa } from "@/lib/date-utils";
import { trackFunnel } from "@/lib/funnel-track";
import { PrefectureCreatorCard } from "@/components/molecules/prefecture-creator-card";
import {
  CREATOR_SEARCH_MAX_QUERY,
  normalizeCreatorSearchQuery,
} from "@/modules/encounter/core/creator-search";
import { color } from "@/theme/tokens";

/** ホームでは最初に3人まで。残りは「ほか N 人」で開く */
const HOME_VISIBLE = 3;

export function OshiSearchEntry() {
  // ゲストは tRPC Provider が遅れてマウントされる経路がある（GuestCreatorSearchPanel と同じ理由）
  const trpcReady = useTrpcReady();
  if (!trpcReady) return null;
  return <OshiSearchEntryInner />;
}

function OshiSearchEntryInner() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const lastTracked = useRef<string | null>(null);

  const submit = () => {
    const q = normalizeCreatorSearchQuery(text);
    if (!q) return;
    setQuery(q);
    setExpanded(false);
    if (lastTracked.current !== q) {
      lastTracked.current = q;
      trackFunnel("creator_search", "home");
    }
  };

  const { data, isFetching, isError } = trpc.zukan.searchCreators.useQuery(
    { query: query ?? undefined },
    { enabled: query !== null, staleTime: 60_000 },
  );

  const creators = data?.creators ?? [];
  const visible = expanded ? creators : creators.slice(0, HOME_VISIBLE);
  const hidden = creators.length - visible.length;

  return (
    <View style={styles.wrap} testID="home-oshi-search">
      <Text style={styles.title}>推しの足あとを探す</Text>
      <View style={styles.inputRow}>
        <MaterialIcons name="search" size={20} color={color.textMuted} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder="X の ID・名前・市区町村"
          placeholderTextColor={color.textHint}
          style={styles.input}
          maxLength={CREATOR_SEARCH_MAX_QUERY}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="X の ID・名前・市区町村で推しの足あとを探す"
          testID="home-oshi-search-input"
        />
        <Pressable
          onPress={submit}
          accessibilityRole="button"
          accessibilityLabel="探す"
          testID="home-oshi-search-submit"
          style={({ pressed }) => [styles.submit, pressed && styles.pressed]}
        >
          <Text style={styles.submitText}>探す</Text>
        </Pressable>
      </View>

      {query === null ? null : isError ? (
        <Text style={styles.note}>読み込めませんでした。時間をおいてもう一度探してください</Text>
      ) : isFetching && !data ? (
        <Text style={styles.note}>探しています…</Text>
      ) : creators.length === 0 ? (
        <Text style={styles.note}>「{query}」に当たる人はいません。X の ID は @ なしでも探せます</Text>
      ) : (
        <View style={styles.list}>
          <Text style={styles.note}>押すと、その人の足あとを地図でたどれます</Text>
          {visible.map((c) => (
            <PrefectureCreatorCard
              key={c.userId}
              creator={c}
              onPress={(slug) => navigate.toPublicTrail(slug)}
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
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}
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
    // ゲストのホームは alignItems:center の列に入るので、伸ばさないと入力欄が縮む
    alignSelf: "stretch",
    width: "100%",
    maxWidth: 560,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 16,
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
    paddingLeft: 12,
    paddingRight: 4,
    minHeight: 48,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: color.textPrimary,
    paddingVertical: 10,
  },
  submit: {
    backgroundColor: color.accentPrimary,
    borderRadius: 6,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: "center",
  },
  submitText: {
    fontSize: 15,
    fontWeight: "800",
    color: color.textOnAccent,
  },
  note: {
    fontSize: 13,
    color: color.textMuted,
    lineHeight: 20,
    marginTop: 8,
  },
  list: {
    gap: 8,
  },
  more: {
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
