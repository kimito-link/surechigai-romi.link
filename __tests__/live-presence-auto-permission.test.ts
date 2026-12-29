/**
 * 居場所 ON の人に、位置情報の許可の確認が出続けた不具合の再発防止
 * （2026-12-29 moto g64y の 1.0.6。閉じても「許可しない」でも、戻るたびにまた出た）。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ensureAutoLocationPermission,
  resetAutoLocationPermissionForTest,
} from "@/lib/live-presence-auto-permission";

function api(initial: { status: string; canAskAgain?: boolean }, answer = { status: "denied" }) {
  return {
    getForegroundPermissionsAsync: vi.fn().mockResolvedValue(initial),
    requestForegroundPermissionsAsync: vi.fn().mockResolvedValue(answer),
  };
}

beforeEach(() => resetAutoLocationPermissionForTest());

describe("居場所の自動送信の位置情報の許可", () => {
  it("断られたら、アプリに戻ってきても（何度呼ばれても）聞き直さない", async () => {
    const L = api({ status: "undetermined", canAskAgain: true });
    expect(await ensureAutoLocationPermission(L)).toBe(false);
    expect(await ensureAutoLocationPermission(L)).toBe(false);
    expect(await ensureAutoLocationPermission(L)).toBe(false);
    expect(L.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("許可の確認が出ている間に重ねて呼ばれても、確認は1つだけ", async () => {
    const L = api({ status: "undetermined", canAskAgain: true });
    await Promise.all([ensureAutoLocationPermission(L), ensureAutoLocationPermission(L)]);
    expect(L.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("すでに許可されていれば聞かずに使う", async () => {
    const L = api({ status: "granted" });
    expect(await ensureAutoLocationPermission(L)).toBe(true);
    expect(L.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("もう聞けない（canAskAgain=false）ときは聞かない", async () => {
    const L = api({ status: "denied", canAskAgain: false });
    expect(await ensureAutoLocationPermission(L)).toBe(false);
    expect(L.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("許可されたら true", async () => {
    const L = api({ status: "undetermined", canAskAgain: true }, { status: "granted" });
    expect(await ensureAutoLocationPermission(L)).toBe(true);
  });

  it("居場所の自動送信は、この関数を通して許可を確かめる（直接 request しない）", () => {
    const src = readFileSync(join(process.cwd(), "hooks/use-live-presence.ts"), "utf8");
    const start = src.indexOf("const startWatching");
    const body = src.slice(start, src.indexOf("}, [sendPulse, stopWatching]);", start));
    expect(body).toContain("ensureAutoLocationPermission(Location)");
    expect(body).not.toContain("requestForegroundPermissionsAsync");
  });
});
