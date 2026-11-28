import { NextResponse, type NextRequest } from "next/server";
import { parsePublicProfileHtml } from "@/features/import/adapters/publicPage";
import type { AdapterResult } from "@/features/import/types";
import { normalizeUsername } from "@/features/import/username";

export const dynamic = "force-dynamic";

/** Parse Instagram HTML fetched by the client (extension / local relay). No outbound IG call. */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { username?: string; html?: string };
    const username = normalizeUsername(body.username ?? "");
    const html = typeof body.html === "string" ? body.html : "";
    if (!username) {
      return NextResponse.json({ error: "Invalid username" }, { status: 400 });
    }
    if (html.length < 200) {
      return NextResponse.json({
        adapter: "public",
        ok: false,
        message: "Profile HTML was empty.",
        fields: {},
      } satisfies AdapterResult);
    }
    return NextResponse.json(parsePublicProfileHtml(html, username));
  } catch (error) {
    const result: AdapterResult = {
      adapter: "public",
      ok: false,
      message: error instanceof Error ? error.message : "Parse failed.",
      fields: {},
    };
    return NextResponse.json(result);
  }
}
