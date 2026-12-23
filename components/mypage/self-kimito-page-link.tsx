/**
 * マイページの自分の札に置く、kimito.link の公開ページへの導線（人の表示ルール 2026-12-23 20:07 JST）。
 * - 公開ページがある → 「kimito.link のページを見る」（自分の kimito.link のページを開く）
 * - 無いと分かった → 本人にだけ「kimito.link でページを作る」（kimito.link のダッシュボードを開くだけ。
 *   こちらからページを作ったり公開したりはしない）
 * - まだ分からない・@ID が無い → 何も出さない（勝手に「無い」と決めない）
 */
import { Pressable, Text } from "react-native";
import MaterialIcons from "@/lib/icons/material-icons";
import { useKimitoPages } from "@/hooks/use-kimito-pages";
import { KIMITO_CREATE_PAGE_LABEL, personCard } from "@/lib/x/person-link";
import { openExternalUrl } from "@/lib/navigation/external-links";
import { color } from "@/theme/tokens";
import { styles } from "@/components/mypage/mypage-screen-styles";
import { useMemo } from "react";

export function SelfKimitoPageLink({ username }: { username: string | null | undefined }) {
  const handles = useMemo(() => [username ?? null], [username]);
  const kimitoPageOf = useKimitoPages(handles);
  const card = personCard({ username, hasKimitoPage: kimitoPageOf(username), isSelf: true });
  const href = card.target === "kimito" ? card.href : card.showCreatePage ? card.createPageHref : null;
  if (!href) return null;
  const label = card.target === "kimito" ? "kimito.link のページを見る" : KIMITO_CREATE_PAGE_LABEL;
  return (
    <Pressable
      onPress={() => void openExternalUrl(href)}
      style={({ pressed }) => [styles.publicPagePreviewLink, pressed && { opacity: 0.7 }]}
      accessibilityRole="link"
    >
      <MaterialIcons name="open-in-new" size={16} color={color.accentIndigo} />
      <Text style={styles.publicPagePreviewText}>{label}</Text>
    </Pressable>
  );
}
