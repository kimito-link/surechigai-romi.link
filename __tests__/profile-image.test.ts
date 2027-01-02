import { describe, expect, it } from "vitest";
import {
  buildTwitterAvatarFallbackUrl,
  decodeClerkProxySrc,
  isKimitoGeneratedProfileImage,
  pickBestProfileImage,
  resolveListProfileImage,
} from "../lib/profile-image.js";

describe("profile-image", () => {
  it("kimito OGP URL を検出する", () => {
    expect(
      isKimitoGeneratedProfileImage(
        "https://kimito.link/streamerfunch/opengraph-image-blhyuj/profile",
      ),
    ).toBe(true);
    expect(
      isKimitoGeneratedProfileImage(
        "https://pbs.twimg.com/profile_images/1/abc_normal.jpg",
      ),
    ).toBe(false);
  });

  it("X アバターを kimito OGP より優先する", () => {
    const picked = pickBestProfileImage(
      "https://kimito.link/user/opengraph-image/profile",
      "https://pbs.twimg.com/profile_images/1/abc_normal.jpg",
    );
    expect(picked).toBe("https://pbs.twimg.com/profile_images/1/abc_400x400.jpg");
  });

  it("kimito OGP のみのとき null を返す", () => {
    expect(
      pickBestProfileImage(
        "https://kimito.link/streamerfunch/opengraph-image-blhyuj/profile",
      ),
    ).toBeNull();
  });

  it("resolveListProfileImage は unavatar にフォールバックする", () => {
    expect(
      resolveListProfileImage(
        "streamerfunch",
        "https://kimito.link/streamerfunch/opengraph-image/profile",
      ),
    ).toBe("https://unavatar.io/x/streamerfunch?fallback=false");
  });

  it("Clerk プロキシ（中身が kimito OGP）も unavatar にフォールバックする", () => {
    expect(
      resolveListProfileImage(
        "streamerfunch",
        "https://img.clerk.com/eyJ0eXBlIjoicHJveHkiLCJzcmMiOiJodHRwczovL2tpbWl0by5saW5rIn0",
      ),
    ).toBe("https://unavatar.io/x/streamerfunch?fallback=false");
  });

  it("X CDN 実画像はそのまま使う", () => {
    expect(
      resolveListProfileImage(
        "streamerfunch",
        "https://img.clerk.com/proxy",
        "https://pbs.twimg.com/profile_images/1/abc_normal.jpg",
      ),
    ).toBe("https://pbs.twimg.com/profile_images/1/abc_400x400.jpg");
  });

  it("Clerk プロキシの中身が X ログインのアイコン（images.clerk.dev/oauth_x）なら 400px 指定付きで使う", () => {
    const enc = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const ok = `https://img.clerk.com/${enc({ type: "proxy", src: "https://images.clerk.dev/oauth_x/img_abc" })}`;
    expect(decodeClerkProxySrc(ok)).toBe("https://images.clerk.dev/oauth_x/img_abc");
    expect(resolveListProfileImage("streamerfunch", ok)).toBe(
      `${ok}?width=400&height=400&fit=crop&quality=90`,
    );
    const uploaded = `https://img.clerk.com/${enc({ type: "proxy", src: "https://images.clerk.dev/uploaded/img_abc" })}`;
    expect(resolveListProfileImage("streamerfunch", uploaded)).toBe(
      "https://unavatar.io/x/streamerfunch?fallback=false",
    );
  });

  it("ピンボケ防止: _mini / _200x200・Clerk 内包 _normal・Google =s96-c を 400px に引き上げる", () => {
    const enc = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

    expect(
      resolveListProfileImage("streamerfunch", "https://pbs.twimg.com/profile_images/1/abc_mini.jpg"),
    ).toBe("https://pbs.twimg.com/profile_images/1/abc_400x400.jpg");

    expect(
      resolveListProfileImage("streamerfunch", "https://pbs.twimg.com/profile_images/1/abc_200x200.jpg"),
    ).toBe("https://pbs.twimg.com/profile_images/1/abc_400x400.jpg");

    // Clerk プロキシに包まれた _normal(48px) は X CDN の _400x400 に直接展開する
    const wrappedX = `https://img.clerk.com/${enc({
      type: "proxy",
      src: "https://pbs.twimg.com/profile_images/1/abc_normal.jpg",
    })}`;
    expect(resolveListProfileImage("streamerfunch", wrappedX)).toBe(
      "https://pbs.twimg.com/profile_images/1/abc_400x400.jpg",
    );

    // X 未連携の Google OAuth アバターも 400px で採用する
    expect(
      resolveListProfileImage(null, "https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c"),
    ).toBe("https://lh3.googleusercontent.com/a/ACg8ocK123=s400-c");

    const googleProxy = `https://img.clerk.com/${enc({
      type: "proxy",
      src: "https://images.clerk.dev/oauth_google/img_xyz",
    })}`;
    expect(resolveListProfileImage(null, googleProxy)).toBe(
      `${googleProxy}?width=400&height=400&fit=crop&quality=90`,
    );
  });

  it("buildTwitterAvatarFallbackUrl を生成する", () => {
    expect(buildTwitterAvatarFallbackUrl("@streamerfunch")).toBe(
      "https://unavatar.io/x/streamerfunch?fallback=false",
    );
  });
});
