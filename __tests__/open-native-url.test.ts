/**
 * Android で https のリンクが開かない不具合の再発防止（2026-12-29、moto g64y の 1.0.6 で発見）。
 *
 * Android 11 以降は、その URL を受け持つアプリ（YouTube・X・kimito.link のアプリ）が
 * <queries> に無いと Linking.canOpenURL が false を返す。そこで止めると、
 * 「【LIVE配信】」や「kimito.link のプロフィールを見る」が開かない。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const linking = vi.hoisted(() => ({ canOpenURL: vi.fn(), openURL: vi.fn() }));
vi.mock("react-native", () => ({ Platform: { OS: "android" }, Linking: linking }));

import { openNativeUrl } from "@/lib/navigation/open-native-url";
import { openExternalUrl, openUserProvidedUrl } from "@/lib/navigation/external-links";
import { openMapsDirections } from "@/lib/navigation/open-maps-directions";

beforeEach(() => {
  linking.canOpenURL.mockReset().mockResolvedValue(false); // 受け持つアプリが見えない端末
  linking.openURL.mockReset().mockResolvedValue(undefined);
});

describe("ネイティブで https を開く", () => {
  it("canOpenURL が false でも https は openURL で開く", async () => {
    await expect(openNativeUrl("https://www.youtube.com/watch?v=abc")).resolves.toBe(true);
    expect(linking.openURL).toHaveBeenCalledWith("https://www.youtube.com/watch?v=abc");
    expect(linking.canOpenURL).not.toHaveBeenCalled();
  });

  it("https 以外は canOpenURL で確かめ、false なら開かない", async () => {
    await expect(openNativeUrl("tel:0120000000")).resolves.toBe(false);
    expect(linking.openURL).not.toHaveBeenCalled();
  });

  it("運営のリンク（ライブ配信・kimito.link）が canOpenURL false の端末でも開く", async () => {
    await expect(openExternalUrl("https://www.youtube.com/watch?v=abc")).resolves.toBe(true);
    await expect(openExternalUrl("https://kimito.link/ruseak/")).resolves.toBe(true);
    expect(linking.openURL).toHaveBeenCalledTimes(2);
  });

  it("利用者の https リンクと道順も開く", async () => {
    await expect(openUserProvidedUrl("https://example.com/live")).resolves.toBe(true);
    await expect(openMapsDirections({ lat: 35.68, lng: 139.76 } as never)).resolves.toBe(true);
    expect(linking.openURL).toHaveBeenCalledTimes(2);
  });

  it("本当に開けないとき（openURL が投げる）は false", async () => {
    linking.openURL.mockRejectedValueOnce(new Error("No Activity found"));
    await expect(openExternalUrl("https://www.youtube.com/watch?v=abc")).resolves.toBe(false);
  });
});
