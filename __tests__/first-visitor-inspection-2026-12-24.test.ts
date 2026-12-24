/**
 * 2026-12-24 ユーザー目線の点検（1.0.5 をストアに出す前）で直したものの見張り。
 * 実際の画面は Playwright で見比べた。ここでは、同じ作りに戻ったら落ちるところだけを見る。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeTabHeaderSpacerHeight } from "@/lib/layout/header-chrome";
import { APP_HEADER_CHROME_HEIGHT_COMPACT, APP_HEADER_CHROME_HEIGHT_FULL } from "@/theme/tokens";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("相手の軌跡 /u/ のヘッダーのログインボタン", () => {
  it("Link asChild の中の Pressable に関数の style を渡さない（Web で背景が落ち、白文字だけで見えなくなる）", () => {
    const src = read("components/organisms/public-share-header.tsx");
    const afterLink = src.slice(src.indexOf("asChild"));
    const pressable = afterLink.slice(afterLink.indexOf("<Pressable"), afterLink.indexOf(">", afterLink.indexOf("<Pressable")));
    expect(pressable).not.toMatch(/style=\{\(\{/);
    expect(pressable).toMatch(/styles\.loginBtn/);
  });
});

describe("タブ外の Web 画面のヘッダー下の余白", () => {
  it("細いヘッダーは太いヘッダー分（124px）を空けない", () => {
    const guest = computeTabHeaderSpacerHeight({ variant: "compact", windowWidth: 390, hasLoggedInAccountRow: false });
    expect(guest).toBe(APP_HEADER_CHROME_HEIGHT_COMPACT);
    expect(guest).toBeLessThan(APP_HEADER_CHROME_HEIGHT_FULL);
  });

  it("ScreenContainer は compact と独自ヘッダーの高さを useAppChromeInset に渡す", () => {
    const src = read("components/organisms/screen-container.tsx");
    expect(src).toMatch(/useAppChromeInset\(undefined, headerChromeHeight\)/);
    expect(src).toMatch(/headerProps\?\.variant === "compact"/);
    expect(read("app/u/[slug].tsx")).toMatch(/headerSlotHeight=\{PUBLIC_SHARE_HEADER_CHROME_HEIGHT\}/);
  });

  it("PC 幅のタブ外の画面にもサイドナビを出す（左の空白帯と横いっぱいの下メニューにしない）", () => {
    const src = read("components/organisms/screen-container.tsx");
    expect(src).toMatch(/<WebSideNav \/>/);
    expect(src).toMatch(/marginLeft: WEB_SIDE_NAV_WIDTH/);
  });
});

describe("当日ページ・会場のいま（開始前）", () => {
  const src = read("components/events/events-screen.tsx");
  it("開始前は「いまここにいる」がいつ出るかを書く", () => {
    expect(src).toMatch(/から、ここに「いまここにいる」ボタンが出ます/);
  });
  it("開始前で 0 人のときは「参加表明 0人」を出さない", () => {
    expect(src).toMatch(/showParticipantCount = !\(upcoming && event\.participantCount === 0\)/);
  });
  it("当日ページはシェアする前に文章と地図カード（/api/og）を見せる", () => {
    const page = read("app/e/[id].tsx");
    expect(page).toMatch(/testID="event-share-preview"/);
    expect(page).toMatch(/buildOgRedirectImageTarget/);
  });
});

describe("未ログインの案内画面", () => {
  it("ボタンに見える枠は押すとログイン案内を開く", () => {
    const src = read("components/organisms/one-tap-guest-shell.tsx");
    expect(src).toMatch(/<BenefitRow benefits=\{benefits\} onPress=\{handleLogin\} \/>/);
    expect(src).toMatch(/<BenefitRow benefits=\{benefits\} overlay onPress=\{handleLogin\} \/>/);
  });
  it("マイページの見本に「ずっと読み込み中」に見える灰色の棒を使わない", () => {
    const src = read("components/organisms/one-tap-guest-previews.tsx");
    expect(src).not.toMatch(/styles\.skeleton\b/);
  });
});
