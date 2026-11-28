import { NextResponse, type NextRequest } from "next/server";
import {
  adapterFromUser,
  mediaFieldCount,
  mergePublicResults,
  parsePublicProfileHtml,
} from "@/features/import/adapters/publicPage";
import type { AdapterResult } from "@/features/import/types";
import { normalizeUsername } from "@/features/import/username";

export const dynamic = "force-dynamic";

/** Parse Instagram HTML / web_profile_info JSON fetched by the client helper. No outbound IG call. */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username?: string;
      html?: string;
      user?: Record<string, unknown>;
    };
    const username = normalizeUsername(body.username ?? "");
    const html = typeof body.html === "string" ? body.html : "";
    const user = body.user && typeof body.user === "object" ? body.user : null;
    if (!username) {
      return NextResponse.json({ error: "Invalid username" }, { status: 400 });
    }

    const fromHtml =
      html.length >= 200 ? parsePublicProfileHtml(html, username) : null;
    const fromUser = user ? adapterFromUser(user, username) : null;

    if (fromHtml?.ok && fromUser?.ok) {
      return NextResponse.json(mergePublicResults(fromHtml, fromUser));
    }
    if (fromUser?.ok && mediaFieldCount(fromUser) > 0) return NextResponse.json(fromUser);
    if (fromHtml?.ok) {
      return NextResponse.json(
        fromUser?.ok ? mergePublicResults(fromHtml, fromUser) : fromHtml,
      );
    }
    if (fromUser?.ok) return NextResponse.json(fromUser);

    const result: AdapterResult = fromHtml ?? fromUser ?? {
      adapter: "public",
      ok: false,
      message: "Profile HTML was empty.",
      fields: {},
    };
    return NextResponse.json(result);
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
