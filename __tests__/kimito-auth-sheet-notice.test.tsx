/**
 * kimito.link の認証シートを閉じた・失敗したとき、ログイン画面が無言で終わらない。
 *
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  kimitoSheetResultFromSessionType,
  nextKimitoSheetNotice,
} from "@/lib/auth/kimito-sheet-result";

const rn = vi.hoisted(() => ({ platform: { OS: "ios" as string } }));

vi.mock("react-native", async () => {
  const React = await import("react");
  type AnyProps = Record<string, unknown> & { children?: unknown; style?: unknown };
  const dom =
    (tag: string) =>
    ({ children, style, accessibilityRole, accessibilityLabel, onPress, ...rest }: AnyProps) =>
      React.createElement(
        tag,
        {
          "data-style": JSON.stringify(style ?? null),
          "data-accessibility-role": accessibilityRole,
          role: accessibilityRole === "button" ? "button" : accessibilityRole,
          "aria-label": accessibilityLabel,
          onClick: onPress,
          ...Object.fromEntries(Object.entries(rest).filter(([k]) => k === "id")),
        },
        children as React.ReactNode,
      );
  return {
    Platform: rn.platform,
    View: dom("div"),
    Text: dom("span"),
    Pressable: dom("button"),
    useWindowDimensions: () => ({ width: 390, height: 844 }),
  };
});

vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null, Svg: () => null }));
const login = vi.fn();
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ login }) }));

const { ClerkSignIn } = await import("@/components/organisms/clerk-sign-in");
const { ClerkMountFallback } = await import("@/components/auth/clerk-mount-fallback");

afterEach(() => {
  cleanup();
  login.mockReset();
  rn.platform.OS = "ios";
});

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

describe("認証セッションの結果", () => {
  it("cancel / dismiss は閉じた。それ以外の success 以外は失敗", () => {
    expect(kimitoSheetResultFromSessionType("cancel")).toEqual({
      kind: "cancelled",
      method: "kimito",
    });
    expect(kimitoSheetResultFromSessionType("dismiss")).toEqual({
      kind: "cancelled",
      method: "kimito",
    });
    expect(kimitoSheetResultFromSessionType("locked").kind).toBe("failed");
    expect(kimitoSheetResultFromSessionType("opened").kind).toBe("failed");
    expect(nextKimitoSheetNotice(undefined, "x")).toBeUndefined();
    expect(nextKimitoSheetNotice(undefined, "kimito")).toBeNull();
    expect(
      nextKimitoSheetNotice(
        { kind: "cancelled", method: "kimito", url: "surechigai://oauth-native-callback?ticket=secret" },
        "kimito",
      ),
    ).toEqual({ kind: "cancelled", method: "kimito" });
  });
});

describe.each([
  ["本物のログインボタン", () => render(<ClerkSignIn redirectUrl="/" />)],
  [
    "準備中の同じボタン",
    () => {
      rn.platform.OS = "ios";
      render(<ClerkMountFallback mode="sign-in" />);
    },
  ],
])("%s", (_label, renderUi) => {
  it("キャンセルで案内が出て、もう一度で kimito を呼び、失敗で見出しが変わり、閉じるで消える", async () => {
    login.mockResolvedValue({ kind: "cancelled", method: "kimito" });
    renderUi();

    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();
    await click("kimito.link で続ける");
    expect(login).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenLastCalledWith(undefined, false, "kimito");

    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
    expect(screen.getByText("もう一度押すか、ほかの方法で入れます。")).toBeTruthy();
    expect(document.querySelector('[data-accessibility-role="summary"]')).not.toBeNull();

    const retry = button("もう一度（kimito.link で続ける）");
    expect(JSON.parse(retry.getAttribute("data-style") ?? "{}").minHeight).toBeGreaterThanOrEqual(48);
    await click("もう一度（kimito.link で続ける）");
    expect(login).toHaveBeenCalledTimes(2);
    expect(login).toHaveBeenLastCalledWith(undefined, false, "kimito");

    await click("X で続ける");
    expect(login).toHaveBeenLastCalledWith(undefined, false, "x");
    const apples = screen.getAllByRole("button", { name: "Apple で続ける" });
    await act(async () => {
      fireEvent.click(apples[apples.length - 1]!);
    });
    expect(login).toHaveBeenLastCalledWith(undefined, false, "apple");

    login.mockResolvedValue({ kind: "failed", method: "kimito" });
    await click("もう一度（kimito.link で続ける）");
    expect(screen.getByText("ログインを完了できませんでした。")).toBeTruthy();
    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();
    expect(document.querySelector('[data-accessibility-role="alert"]')).not.toBeNull();

    const calls = login.mock.calls.length;
    await click("閉じる");
    expect(screen.queryByText("ログインを完了できませんでした。")).toBeNull();
    expect(screen.queryByText("もう一度押すか、ほかの方法で入れます。")).toBeNull();
    expect(login.mock.calls.length).toBe(calls);
  });
});

describe("シートを開いている間に準備中の画面が本物に差し替わる", () => {
  it("差し替わった後も、閉じた結果の案内が本物のボタンの下に出る", async () => {
    rn.platform.OS = "ios";
    let resolve!: (v: unknown) => void;
    login.mockReturnValue(new Promise((r) => { resolve = r; }));
    const view = render(<ClerkMountFallback mode="sign-in" />);
    await click("kimito.link で続ける");
    view.unmount();
    render(<ClerkSignIn redirectUrl="/" />);
    await act(async () => {
      resolve({ kind: "cancelled", method: "kimito" });
    });
    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
    await click("閉じる");
    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();
  });
});
