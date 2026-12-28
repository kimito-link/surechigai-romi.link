/**
 * アプリのログインが、X / Apple / kimito の認可画面を閉じた・失敗したあとも行き止まりにならないこと。
 *
 * 2026-12-26 りんくの iPhone（kimito.link）: X のアプリに横取りされ、閉じると何も出なかった。
 * 案内は画面の中に出し、もう一度・ほかの方法・デモ・閉じるは既存の login / onOpenDemo だけを呼ぶ。
 *
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, act, screen } from "@testing-library/react";
import type { ReactNode } from "react";

type AnyProps = Record<string, unknown> & {
  children?: ReactNode;
  style?: unknown;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: string;
  testID?: string;
  disabled?: boolean;
};

vi.mock("react-native", () => {
  const { createElement } = require("react");
  const resolveStyle = (style: unknown) => {
    const value =
      typeof style === "function"
        ? (style as (s: { pressed: boolean }) => unknown)({ pressed: false })
        : style;
    return value && typeof value === "object" ? value : undefined;
  };
  const View = (p: AnyProps) =>
    createElement(
      "div",
      {
        style: resolveStyle(p.style),
        role: p.accessibilityRole,
        "data-testid": p.testID,
      },
      p.children,
    );
  const Text = (p: AnyProps) => createElement("span", { style: resolveStyle(p.style) }, p.children);
  const Pressable = (p: AnyProps) =>
    createElement(
      "button",
      {
        type: "button",
        style: resolveStyle(p.style),
        onClick: p.onPress,
        disabled: p.disabled,
        role: p.accessibilityRole ?? "button",
        "aria-label": p.accessibilityLabel,
      },
      p.children,
    );
  return {
    Platform: { OS: "ios" },
    View,
    Text,
    Pressable,
    ActivityIndicator: () => createElement("span", { "data-testid": "spinner" }),
    useWindowDimensions: () => ({ width: 390, height: 844 }),
  };
});

vi.mock("react-native-svg", () => {
  const { createElement } = require("react");
  const Svg = (p: AnyProps) => createElement("svg", null, p.children);
  const Path = () => createElement("path");
  return { __esModule: true, default: Svg, Path };
});

const login = vi.fn();
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ login }) }));

const { ClerkSignIn } = await import("../clerk-sign-in");
const { NativeSignInFallbackWithNotice } = await import(
  "@/components/auth/native-sign-in-fallback-with-notice"
);
const { resetLoginAttemptForTest } = await import("@/lib/auth/login-attempt");

const X_BODY =
  "X のアプリに切り替わると、ログインが途中で止まることがあります。もう一度押すと、この画面の中で X の「アプリを承認」が出て進めます。続くときは、ほかの方法で入れます。";

function clickLogin(name: string) {
  return act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("ログインを閉じた・失敗したあとの案内", () => {
  beforeEach(() => {
    login.mockReset();
    resetLoginAttemptForTest();
  });

  it("認可画面を閉じたら案内が出て、もう一度で同じ方法の login をもう一度呼ぶ", async () => {
    login.mockResolvedValue("cancelled");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");

    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
    expect(screen.getByText(X_BODY)).toBeTruthy();
    expect(screen.getByTestId("native-login-recover").getAttribute("role")).not.toBe("alert");
    const again = screen.getByRole("button", { name: "もう一度（Xで続ける）" });
    expect((again as HTMLElement).style.minHeight).toBe("48px");

    await act(async () => {
      fireEvent.click(again);
    });
    expect(login).toHaveBeenNthCalledWith(1, undefined, false, "x");
    expect(login).toHaveBeenNthCalledWith(2, undefined, false, "x");
  });

  it("失敗したら見出しが「ログインを完了できませんでした。」になり、読み上げは alert", async () => {
    login.mockResolvedValue("error");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("Apple で続ける");

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("ログインを完了できませんでした。");
    expect(alert.textContent).toContain("もう一度押すか、ほかの方法で入れます。");
    const panel = screen.getByTestId("native-login-recover");
    expect(screen.getByRole("button", { name: "もう一度（Appleで続ける）" })).toBeTruthy();
    expect(panel.textContent).toContain("Xで続ける");
    expect(panel.textContent).toContain("kimito.link で続ける");
  });

  it("準備ができていないときも失敗の案内になる", async () => {
    login.mockResolvedValue("not-ready");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");

    expect(screen.getByRole("alert").textContent).toContain("ログインを完了できませんでした。");
  });

  it("もう一方の方法は、その方法の start を呼ぶだけ", async () => {
    login.mockResolvedValueOnce("cancelled").mockResolvedValueOnce("cancelled");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");
    await clickLogin("Appleで続ける");

    expect(login).toHaveBeenNthCalledWith(2, undefined, false, "apple");
  });

  it("デモアカウントは onOpenDemo を1回呼び、案内は消える", async () => {
    login.mockResolvedValue("cancelled");
    const onOpenDemo = vi.fn();
    render(<ClerkSignIn redirectUrl="/" onOpenDemo={onOpenDemo} />);

    await clickLogin("X（旧 Twitter）で続ける");
    await clickLogin("デモアカウントでログイン");

    expect(onOpenDemo).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("native-login-recover")).toBeNull();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it("onOpenDemo が無ければデモボタンは出さない", async () => {
    login.mockResolvedValue("cancelled");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");

    expect(screen.queryByRole("button", { name: "デモアカウントでログイン" })).toBeNull();
  });

  it("次にログインを始めたら案内は消える", async () => {
    let finish: (value: string) => void = () => {};
    login.mockImplementationOnce(() => Promise.resolve("cancelled"));
    login.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");
    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();

    await clickLogin("もう一度（Xで続ける）");
    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => {
      finish("cancelled");
    });
    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
  });

  it("閉じるで案内が消える。login は増えない", async () => {
    login.mockResolvedValue("cancelled");
    render(<ClerkSignIn redirectUrl="/" />);

    await clickLogin("X（旧 Twitter）で続ける");
    expect(login).toHaveBeenCalledTimes(1);

    await clickLogin("閉じる");

    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();
    expect(screen.queryByText(X_BODY)).toBeNull();
    expect(login).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "X（旧 Twitter）で続ける" })).toBeTruthy();
  });
});

describe("準備中の画面（ClerkMountFallback）から押したとき（#329）", () => {
  beforeEach(() => {
    login.mockReset();
    resetLoginAttemptForTest();
  });

  it("準備中の画面でシートを閉じても案内が出て、もう一度で同じ方法を呼ぶ", async () => {
    login.mockResolvedValue("cancelled");
    render(<NativeSignInFallbackWithNotice />);

    await clickLogin("kimito.link で続ける");

    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
    await clickLogin("もう一度（kimito.link で続ける）");
    expect(login).toHaveBeenNthCalledWith(1, undefined, false, "kimito");
    expect(login).toHaveBeenNthCalledWith(2, undefined, false, "kimito");
  });

  it("シートを開いている間に本物の画面へ差し替わっても、閉じた案内は本物の画面に出る", async () => {
    let finish: (value: string) => void = () => {};
    login.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(<NativeSignInFallbackWithNotice />);
    await clickLogin("X（旧 Twitter）で続ける");

    view.rerender(<ClerkSignIn redirectUrl="/" />);
    expect(screen.queryByText("ログインはまだ完了していません。")).toBeNull();

    await act(async () => {
      finish("cancelled");
    });
    expect(screen.getByText("ログインはまだ完了していません。")).toBeTruthy();
    expect(screen.getByRole("button", { name: "もう一度（Xで続ける）" })).toBeTruthy();
  });

  it("準備中の画面で失敗したら失敗の案内（alert）が出る", async () => {
    login.mockResolvedValue("error");
    render(<NativeSignInFallbackWithNotice />);

    await clickLogin("Apple で続ける");

    expect(screen.getByRole("alert").textContent).toContain("ログインを完了できませんでした。");
  });
});
