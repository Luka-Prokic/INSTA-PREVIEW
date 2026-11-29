import { fieldsLookLikeProfile, mediaFieldCount, mergePublicResults } from "./adapters/publicPage";
import { extensionBridgeAvailable, fetchPublicViaClient } from "./clientBridge";
import { applyManual, emptySnapshot, mergeAdapterResults } from "./mergeSnapshot";
import { cacheSnapshotMedia } from "./cacheMedia";
import type { AdapterResult, ManualOverrides, ProfileSnapshot } from "./types";
import { normalizeUsername } from "./username";

async function fetchGraph(username: string, token: string): Promise<AdapterResult> {
  const res = await fetch("/api/instagram/profile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ username, token }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return {
      adapter: "graph",
      ok: false,
      message: body.error ?? `Request failed (${res.status})`,
      fields: {},
    };
  }
  return (await res.json()) as AdapterResult;
}

async function fetchPublicOnce(path: string, username: string): Promise<AdapterResult> {
  const res = await fetch(`${path}?username=${encodeURIComponent(username)}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return {
      adapter: "public",
      ok: false,
      message: body.error ?? `Request failed (${res.status})`,
      fields: {},
    };
  }
  return (await res.json()) as AdapterResult;
}

/** Prefer timeline media over og/meta-only shells (common on Vercel). */
function preferRicher(a: AdapterResult | null, b: AdapterResult): AdapterResult {
  if (!a?.ok) return b;
  if (!b.ok) return a;
  return mergePublicResults(a, b);
}

function hasGridMedia(result: AdapterResult): boolean {
  return mediaFieldCount(result) > 0;
}

async function fetchPublic(username: string): Promise<AdapterResult> {
  // Object bag so assignments stay visible to the type checker (closure mutates confuse TS).
  const state: { best: AdapterResult | null; lastFail: AdapterResult | null } = {
    best: null,
    lastFail: null,
  };

  const consider = (result: AdapterResult | null | undefined) => {
    if (!result) return;
    if (!result.ok) {
      state.lastFail = result;
      return;
    }
    state.best = preferRicher(state.best, result);
  };

  // 1) Client IP via helper extension (most reliable on production).
  if (typeof window !== "undefined") {
    try {
      consider(await fetchPublicViaClient(username));
    } catch {
      // fall through to server routes
    }
  }

  // Stop early only when we already have posts for the grid.
  if (state.best && hasGridMedia(state.best)) return state.best;

  // 2) Edge + crawler UA (sometimes works on Vercel; often meta-only).
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      consider(await fetchPublicOnce("/api/instagram/edge", username));
      if (state.best && hasGridMedia(state.best)) return state.best;
    } catch (error) {
      state.lastFail = {
        adapter: "public",
        ok: false,
        message: error instanceof Error ? error.message : "Public adapter failed.",
        fields: {},
      };
    }
  }

  // 3) Node public route (works on residential / local; usually blocked on Vercel).
  try {
    consider(await fetchPublicOnce("/api/instagram/public", username));
  } catch (error) {
    state.lastFail = {
      adapter: "public",
      ok: false,
      message: error instanceof Error ? error.message : "Public adapter failed.",
      fields: {},
    };
  }

  if (state.best?.ok) {
    if (!hasGridMedia(state.best) && !extensionBridgeAvailable()) {
      return {
        ...state.best,
        message:
          "Loaded profile details without posts. Instagram often blocks the grid from this host - install the GRID helper extension, then retry.",
      };
    }
    return state.best;
  }

  return (
    state.lastFail ?? {
      adapter: "public",
      ok: false,
      message: "Public adapter failed.",
      fields: {},
    }
  );
}

export type ImportOptions = {
  /** Optional. When set, Graph runs for the token owner’s account. */
  token?: string;
  skipPublic?: boolean;
  cacheImages?: boolean;
  manual?: ManualOverrides;
};

export async function importProfile(
  rawUsername: string,
  options: ImportOptions = {},
): Promise<ProfileSnapshot> {
  const username = normalizeUsername(rawUsername);
  if (!username) throw new Error("Enter a valid Instagram username.");

  const token = options.token?.trim() ?? "";
  const results: AdapterResult[] = [];

  if (token) {
    results.push(await fetchGraph(username, token));
  }

  if (!options.skipPublic) {
    try {
      results.push(await fetchPublic(username));
    } catch (error) {
      results.push({
        adapter: "public",
        ok: false,
        message: error instanceof Error ? error.message : "Public adapter failed.",
        fields: {},
      });
    }
  }

  if (results.length === 0) {
    throw new Error("Nothing to import - enable public import or paste an access token.");
  }

  let snapshot = mergeAdapterResults(username, results);
  const anyOk = results.some((r) => r.ok);
  // Guard: adapter "ok" with only a brand glyph / stub must not become a hollow Connected shell.
  if (!anyOk || !fieldsLookLikeProfile(snapshot.fields)) {
    snapshot = emptySnapshot(username);
    snapshot.reports = results.map(({ adapter, ok, message }) => ({ adapter, ok, message }));
    const detail = results
      .map((r) => r.message)
      .filter(Boolean)
      .join(" · ");
    throw new Error(
      detail
        ? `Couldn't load @${username}. ${detail}`
        : `Couldn't load @${username}. The profile may be private, or Instagram blocked the request.`,
    );
  }

  if (options.cacheImages !== false) {
    snapshot = await cacheSnapshotMedia(snapshot);
  }

  if (options.manual) snapshot = applyManual(snapshot, options.manual);

  const media = snapshot.fields.media;
  const mediaCount =
    media.status === "ok" && Array.isArray(media.value) ? media.value.length : 0;
  if (mediaCount === 0) {
    const hint = results.map((r) => r.message).find(Boolean);
    snapshot.reports = [
      ...snapshot.reports,
      {
        adapter: "public",
        ok: true,
        message:
          hint ??
          "Profile details loaded without posts. Retry, install the GRID helper extension, or add media manually.",
      },
    ];
  }

  return snapshot;
}
