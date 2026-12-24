import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" }, Share: { share: vi.fn() }, Linking: { openURL: vi.fn(), canOpenURL: vi.fn() } }));
vi.mock("expo-haptics", () => ({ impactAsync: vi.fn(), ImpactFeedbackStyle: { Light: "light" } }));
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn() }));

const { buildJoinShareText, buildMyLocationShareText, shareMyLocation, JOIN_SHARE_TEXT } = await import("@/lib/share");

describe("初めてのチェックインのシェア（すれ違ひ通信参加したよ！）", () => {
  it("りんくさん指定の文言（表記はアプリ名の「すれ違ひ」）", () => {
    expect(JOIN_SHARE_TEXT).toBe("すれ違ひ通信参加したよ！");
    expect(buildJoinShareText().text).toBe("すれ違ひ通信参加したよ！");
    expect(buildJoinShareText().hashtags).toEqual(["君斗りんくのすれ違ひ通信"]);
  });

  it("kind=join の下書きは本文だけ変わり、リンクは同じ地図カードの /s/<id>", async () => {
    const opened: string[] = [];
    vi.stubGlobal("window", { open: (u: string) => (opened.push(u), {}) });
    const ok = await shareMyLocation("https://surechigai.kimito.link/s/abc123", "茅野市", { kind: "join" });
    expect(ok).toBe(true);
    const url = new URL(opened[0]);
    expect(url.searchParams.get("text")).toBe("すれ違ひ通信参加したよ！");
    expect(url.searchParams.get("url")).toBe("https://surechigai.kimito.link/s/abc123");
    vi.unstubAllGlobals();
  });

  it("いつもの「〇〇にいるよ」の本文は変えない", () => {
    expect(buildMyLocationShareText("茅野市").text).toBe("茅野市にいるよ。キミの現在地を刻む。");
  });
});
