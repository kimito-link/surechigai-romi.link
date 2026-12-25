/**
 * 共通ルール8「リリース前に、古い版で案内が出ること・最新版で出ないことを確かめる」を、
 * 起動時に実際に走る checkNativeStoreUpdate を動かして確かめる（ネイティブ部品はモック）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  os: "ios" as "ios" | "android",
  version: "1.0.3",
  storage: new Map<string, string>(),
  alerts: [] as Array<{ title: string; body: string; buttons: Array<{ text: string; onPress?: () => void }> }>,
  opened: [] as string[],
  inApp: { available: true, started: [] as boolean[], throws: false },
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.os;
    },
    select: (o: Record<string, unknown>) => o[state.os] ?? o.default,
  },
  Alert: {
    alert: (title: string, body: string, buttons: Array<{ text: string; onPress?: () => void }>) => {
      state.alerts.push({ title, body, buttons });
    },
  },
  Linking: {
    openURL: async (url: string) => {
      state.opened.push(url);
    },
  },
}));
vi.mock("expo-constants", () => ({
  default: {
    get expoConfig() {
      return { version: state.version };
    },
  },
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => state.storage.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      state.storage.set(k, v);
    },
  },
}));
vi.mock("expo", () => ({
  requireOptionalNativeModule: (name: string) => {
    if (name !== "PlayInAppUpdate" || state.os !== "android") return null;
    return {
      startImmediateUpdate: async () => {
        if (state.inApp.throws) throw new Error("play unavailable");
        state.inApp.started.push(true);
        return state.inApp.available;
      },
    };
  },
}));

function serve(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, json: async () => body })),
  );
}

const STORE = { ok: true, ios: "1.0.4", android: "1.0.4", notes: { ios: "どの画面からでもチェックイン", android: "どの画面からでもチェックイン" } };

async function run() {
  const mod = await import("@/lib/notifications/native-store-update");
  const p = mod.checkNativeStoreUpdate();
  await vi.advanceTimersByTimeAsync(5_000);
  await p;
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  state.os = "ios";
  state.version = "1.0.3";
  state.storage.clear();
  state.alerts.length = 0;
  state.opened.length = 0;
  state.inApp = { available: true, started: [], throws: false };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("古い版では案内が出て、最新版では出ない", () => {
  it("iOS 1.0.3 でストアが 1.0.4 → 一言つきの案内。「更新する」で App Store アプリを開く", async () => {
    serve(STORE);
    await run();
    expect(state.alerts).toHaveLength(1);
    const a = state.alerts[0];
    expect(a.title).toBe("新しい版が出ています");
    expect(a.body).toContain("1.0.4");
    expect(a.body).toContain("良くなったこと: どの画面からでもチェックイン");
    expect(a.buttons.map((b) => b.text)).toEqual(["あとで", "更新する"]);
    a.buttons[1].onPress?.();
    await vi.waitFor(() => expect(state.opened).toEqual(["itms-apps://apps.apple.com/app/id6796909175"]));
  });

  it("最新版（1.0.4）や審査中の新しい版（1.0.5）では出ない", async () => {
    serve(STORE);
    state.version = "1.0.4";
    await run();
    vi.resetModules();
    state.version = "1.0.5";
    await run();
    expect(state.alerts).toHaveLength(0);
  });

  it("版の確認に失敗しても何も出さず、落ちない", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await run();
    vi.resetModules();
    serve({ ok: false });
    await run();
    expect(state.alerts).toHaveLength(0);
  });

  it("「あとで」を押すと、同じ版では次の起動でも出ない", async () => {
    serve(STORE);
    await run();
    state.alerts[0].buttons[0].onPress?.();
    await vi.advanceTimersByTimeAsync(0);
    vi.resetModules();
    await run();
    expect(state.alerts).toHaveLength(1);
  });
});

describe("ヘッダーの「やること」は更新するまで残る（2026-12-25）", () => {
  it("取得に失敗したときは前の状態を保ち、次の前面復帰で取り直す", async () => {
    serve(STORE);
    const mod = await import("@/lib/notifications/native-store-update");
    const p = mod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.4");
    state.alerts[0].buttons[0].onPress?.();

    // 30分後、通信に失敗 → 印は残る
    await vi.advanceTimersByTimeAsync(31 * 60 * 1000);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await mod.checkNativeStoreUpdate();
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.4");

    // 失敗のすぐあとでも取り直す（30分待たない）
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ...STORE, ios: "1.0.5" }) }));
    vi.stubGlobal("fetch", fetchMock);
    await mod.checkNativeStoreUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.5");
  });

  it("一度 1.0.5 を知ったあと、古い写しの 1.0.4 が返っても印は消さず、次の前面復帰で取り直す", async () => {
    serve({ ...STORE, ios: "1.0.5" });
    const mod = await import("@/lib/notifications/native-store-update");
    const p = mod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.5");
    state.alerts[0].buttons[0].onPress?.();

    await vi.advanceTimersByTimeAsync(31 * 60 * 1000);
    serve({ ...STORE, ios: "1.0.4" });
    await mod.checkNativeStoreUpdate();
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.5");

    // 30分待たずに取り直す
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ...STORE, ios: "1.0.5" }) }));
    vi.stubGlobal("fetch", fetchMock);
    await mod.checkNativeStoreUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.5");
  });

  it("起動時に取得失敗なら出さない", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const mod = await import("@/lib/notifications/native-store-update");
    const p = mod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(mod.getPendingStoreUpdate()).toBeNull();
  });

  it("古い版では「あとで」を押しても残り、最新版では出ない", async () => {
    serve(STORE);
    const mod = await import("@/lib/notifications/native-store-update");
    const p = mod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(mod.getPendingStoreUpdate()).toMatchObject({ latest: "1.0.4", current: "1.0.3", platform: "ios" });
    state.alerts[0].buttons[0].onPress?.();
    expect(mod.getPendingStoreUpdate()?.latest).toBe("1.0.4");

    vi.resetModules();
    state.version = "1.0.4";
    const latestMod = await import("@/lib/notifications/native-store-update");
    const p2 = latestMod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p2;
    expect(latestMod.getPendingStoreUpdate()).toBeNull();
  });

  it("印が変わると購読者に知らせる", async () => {
    serve(STORE);
    const mod = await import("@/lib/notifications/native-store-update");
    const seen: Array<string | null> = [];
    mod.subscribePendingStoreUpdate(() => seen.push(mod.getPendingStoreUpdate()?.latest ?? null));
    const p = mod.checkNativeStoreUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(seen).toEqual(["1.0.4"]);
  });

  it("ヘッダーの両方の形に置いてある", async () => {
    const fs = await import("node:fs");
    const header = fs.readFileSync("components/organisms/app-header.tsx", "utf8");
    expect(header.match(/<HeaderUpdateTodo compact=\{windowWidth < 480\} \/>/g)?.length).toBe(2);
    // 未ログインのホーム（ネイティブ）にも置く
    expect(fs.readFileSync("components/post/guest-home-shell-header.tsx", "utf8")).toContain("<HeaderUpdateTodo compact />");
    // Web は何も描かない別ファイル（版確認・Modal を Web のチャンクに入れない）
    expect(fs.readFileSync("components/molecules/header-update-todo.web.tsx", "utf8")).toContain("return null");
    const todo = fs.readFileSync("components/molecules/header-update-todo.tsx", "utf8");
    expect(todo).toContain("pendingUpdateTodoCopy");
    expect(todo).toContain("openStore(pending.platform)");
  });
});

describe("Android は Google Play のアプリ内更新", () => {
  it("「更新する」で Play のアプリ内更新（即時）を始める", async () => {
    state.os = "android";
    serve(STORE);
    await run();
    expect(state.alerts[0].body).toContain("Google Play");
    state.alerts[0].buttons[1].onPress?.();
    await vi.waitFor(() => expect(state.inApp.started).toEqual([true]));
    expect(state.opened).toEqual([]);
  });

  it("アプリ内更新が使えない（例外・始められない）ときは Play のページを開く", async () => {
    state.os = "android";
    state.inApp.throws = true;
    serve(STORE);
    await run();
    state.alerts[0].buttons[1].onPress?.();
    await vi.waitFor(() => expect(state.opened).toEqual(["market://details?id=com.kimito.link.surechigai"]));

    vi.resetModules();
    state.alerts.length = 0;
    state.opened.length = 0;
    state.storage.clear();
    state.inApp = { available: false, started: [], throws: false };
    await run();
    state.alerts[0].buttons[1].onPress?.();
    await vi.waitFor(() => expect(state.opened).toEqual(["market://details?id=com.kimito.link.surechigai"]));
  });

  it("Android のネイティブ部品は Android だけ（iOS に足さない）", async () => {
    const fs = await import("node:fs");
    const config = JSON.parse(fs.readFileSync("modules/play-in-app-update/expo-module.config.json", "utf8"));
    expect(config.platforms).toEqual(["android"]);
    const kt = fs.readFileSync(
      "modules/play-in-app-update/android/src/main/java/expo/modules/playinappupdate/PlayInAppUpdateModule.kt",
      "utf8",
    );
    expect(kt).toContain('Name("PlayInAppUpdate")');
    expect(kt).toContain("AppUpdateType.IMMEDIATE");
  });
});
