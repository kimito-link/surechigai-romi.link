/**
 * 人の札を押したときの開き方（personCard() の値を受け取る）。
 * - kimito.link のページ（external）→ openExternalUrl（Web は新しいタブ・ネイティブは Linking。kimito.link は許可リスト済み）
 * - アプリの中のプロフィール（/u/<slug>）→ navigate.toPublicTrail（router.push は直接使わない・lib/navigation 経由）
 * - 押せない札（href が無い）→ 何もしない（呼ぶ側で Pressable にしない）
 * ★X へは開かない（X は kimito.link のページか、アプリの中のプロフィールの「X で見る」から）。
 */
import { openExternalUrl } from "@/lib/navigation/external-links";
import { navigate } from "@/lib/navigation/app-routes";
import type { PersonCard } from "@/lib/x/person-link";

export function openPersonCard(card: Pick<PersonCard, "href" | "external">): void {
  if (!card.href) return;
  if (card.external) {
    void openExternalUrl(card.href);
    return;
  }
  // このアプリのアプリ内プロフィールは /u/<slug>（相手の軌跡）だけ。
  const m = /^\/u\/([A-Za-z0-9]{1,16})$/.exec(card.href);
  if (m) navigate.toPublicTrail(m[1]);
}
