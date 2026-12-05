import { describe, expect, it } from "vitest";
import { FUNNEL_ENTRIES, FUNNEL_STEPS } from "@/modules/encounter/core/funnel";
import { LP_SOURCES, normalizeLpSource, rememberLpSource, takeLpSourceEntry } from "@/lib/funnel/lp-signin-source";

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("lp signin source", () => {
  it("許可語だけを受け取る", () => {
    expect(normalizeLpSource("line")).toBe("line");
    expect(normalizeLpSource(["x"])).toBe("x");
    expect(normalizeLpSource("evil")).toBeNull();
    expect(normalizeLpSource(undefined)).toBeNull();
  });
  it("覚えた流入元は1回だけ取り出せる", () => {
    const s = memoryStore();
    rememberLpSource("qr", s);
    expect(takeLpSourceEntry(s)).toBe("from_qr");
    expect(takeLpSourceEntry(s)).toBeNull();
  });
  it("許可外は覚えない", () => {
    const s = memoryStore();
    rememberLpSource("hack", s);
    expect(takeLpSourceEntry(s)).toBeNull();
  });
  it("すべての流入元と lp_signin がサーバーの許可リストにある", () => {
    for (const src of LP_SOURCES) expect(FUNNEL_ENTRIES as readonly string[]).toContain(`from_${src}`);
    expect(FUNNEL_STEPS as readonly string[]).toContain("lp_signin");
  });
});
