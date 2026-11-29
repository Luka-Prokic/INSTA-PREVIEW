import { NextResponse, type NextRequest } from "next/server";
import {
  fetchWebProfileInfoPublic,
  mediaFieldCount,
  mergePublicResults,
  parsePublicProfileHtml,
} from "@/features/import/adapters/publicPage";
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
 * Meta-only hits are enriched with web_profile_info when possible (for the grid).
 */
export async function GET(request: NextRequest) {
  const username = normalizeUsername(request.nextUrl.searchParams.get("username") ?? "");
  if (!username) {
    return NextResponse.json({ error: "Invalid username" }, { status: 400 });
  }

  let last: AdapterResult | null = null;
  let best: AdapterResult | null = null;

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
        if (mediaFieldCount(parsed) > 0) return NextResponse.json(parsed);
        best = parsed;
      } catch {
        // try next UA / pass
      }
    }
  }

  // Crawler pages on cloud IPs often ship og/meta without timeline media - try JSON API.
  // Always attempt enrichment (even after a media hit above we return early).
  try {
    const fromApi = await fetchWebProfileInfoPublic(username);
    if (fromApi?.ok) {
      if (best?.ok) return NextResponse.json(mergePublicResults(best, fromApi));
      return NextResponse.json(fromApi);
    }
  } catch {
    // keep best meta-only result
  }

  // Second API pass after a short delay - Instagram rate-limits burst fetches from cloud IPs.
  if (best?.ok && mediaFieldCount(best) === 0) {
    try {
      await new Promise((r) => setTimeout(r, 400));
      const retryApi = await fetchWebProfileInfoPublic(username);
      if (retryApi?.ok) {
        return NextResponse.json(mergePublicResults(best, retryApi));
      }
    } catch {
      // keep best
    }
  }

  const result: AdapterResult = best ?? last ?? {
    adapter: "public",
    ok: false,
    message:
      "Instagram blocked this host. Install the GRID helper extension (extensions/ig-connect), retry, or use Edit profile / Blank grid.",
    fields: {},
  };
  if (result.ok && mediaFieldCount(result) === 0) {
    result.message =
      "Loaded profile details without posts. Instagram blocked the grid from this host - install the GRID helper extension, then retry.";
  }
  return NextResponse.json(result);
}
