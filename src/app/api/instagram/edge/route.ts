import { NextResponse, type NextRequest } from "next/server";
import { parsePublicProfileHtml } from "@/features/import/adapters/publicPage";
import type { AdapterResult } from "@/features/import/types";
import { normalizeUsername } from "@/features/import/username";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const CRAWLER_UAS = [
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Twitterbot/1.0",
] as const;

/**
 * Edge runtime + crawler UAs. On some Vercel deployments this egress path still
 * receives og/meta + Relay JSON when the Node serverless IP is soft-404'd.
 */
export async function GET(request: NextRequest) {
  const username = normalizeUsername(request.nextUrl.searchParams.get("username") ?? "");
  if (!username) {
    return NextResponse.json({ error: "Invalid username" }, { status: 400 });
  }

  let last: AdapterResult | null = null;
  let best: AdapterResult | null = null;

  // Two passes - Instagram's Edge answers flip between login shell and real profile HTML.
  for (let pass = 0; pass < 2; pass++) {
    for (const ua of CRAWLER_UAS) {
      try {
        const res = await fetch(`https://www.instagram.com/${encodeURIComponent(username)}/`, {
          redirect: "follow",
          headers: {
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "User-Agent": ua,
          },
        });
        if (!res.ok) continue;
        const parsed = parsePublicProfileHtml(await res.text(), username);
        if (!parsed.ok) {
          last = parsed;
          continue;
        }
        const media =
          parsed.fields.media?.status === "ok" && Array.isArray(parsed.fields.media.value)
            ? parsed.fields.media.value.length
            : 0;
        if (media > 0) return NextResponse.json(parsed);
        best = parsed;
      } catch {
        // try next UA / pass
      }
    }
    if (best?.ok) return NextResponse.json(best);
  }

  const result: AdapterResult = best ?? last ?? {
    adapter: "public",
    ok: false,
    message: "Instagram blocked this host. Try again from a local dev server, or use Edit profile / Blank grid.",
    fields: {},
  };
  return NextResponse.json(result);
}
