import { describe, expect, it } from "vitest";
import { parsePublicProfileHtml } from "./publicPage";

describe("parsePublicProfileHtml", () => {
  it("parses crawler-style embedded user + loose media without shortcodes", () => {
    const user = {
      username: "lavanda.pozarevac",
      full_name: "Peglaonica | Perionica",
      biography: "pranje",
      follower_count: 444,
      following_count: 31,
      profile_pic_url: "https://cdn.example/avatar.jpg",
      is_verified: false,
    };
    const mediaNode = {
      pk: "4039741643816752827",
      id: "POLARIS_4039741643816752827",
      media_type: 1,
      __typename: "XIGPolarisImageMedia",
      display_uri: "https://cdn.example/post.jpg",
    };
    const html = `
      <html><head>
        <meta property="og:title" content="Peglaonica | Perionica (@lavanda.pozarevac)" />
        <meta property="og:description" content="444 Followers, 31 Following, 9 Posts - See Instagram photos" />
        <meta property="og:image" content="https://cdn.example/avatar.jpg" />
      </head><body>
        <script type="application/json">${JSON.stringify(user)}</script>
        <script type="application/json">${JSON.stringify(mediaNode)}</script>
      </body></html>
    `;
    const result = parsePublicProfileHtml(html, "lavanda.pozarevac");
    expect(result.ok).toBe(true);
    expect(result.fields.displayName).toEqual({ status: "ok", value: "Peglaonica | Perionica" });
    expect(result.fields.followers).toEqual({ status: "ok", value: 444 });
    expect(result.fields.media?.status).toBe("ok");
    const items = result.fields.media?.status === "ok" ? result.fields.media.value : undefined;
    expect(items).toHaveLength(1);
    expect(items?.[0]?.image).toEqual({
      kind: "remote",
      url: "https://cdn.example/post.jpg",
    });
  });

  it("soft-404 copy has no em/en dashes or spaced hyphen clause", () => {
    const html = `
      <html><body>
        <script>show_lox_redesigned_404_page</script>
      </body></html>
    `;
    const result = parsePublicProfileHtml(html, "missing.user");
    expect(result.ok).toBe(false);
    expect(result.message ?? "").not.toMatch(/[\u2014\u2013]/);
    expect(result.message ?? "").not.toContain(" - ");
    expect(result.message ?? "").toContain("soft 404");
    expect(result.message ?? "").toContain("Try again");
  });
});
