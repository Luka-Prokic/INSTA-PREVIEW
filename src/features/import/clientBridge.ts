import type { AdapterResult } from "./types";

const SOURCE_PAGE = "grid-ig";
const SOURCE_EXT = "grid-ig-ext";

type ExtResult = {
  ok: boolean;
  html?: string;
  message?: string;
  status?: number;
};

function parseResponse(body: unknown): AdapterResult {
  return body as AdapterResult;
}

/** True when the unpacked GRID helper extension has injected its bridge. */
export function extensionBridgeAvailable(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as Window & { __GRID_IG_EXT__?: boolean }).__GRID_IG_EXT__);
}

/**
 * Ask the helper extension to fetch Instagram HTML via the visitor's IP
 * (extensions can call instagram.com; page JS cannot because of CORS).
 */
export async function fetchHtmlViaExtension(username: string, timeoutMs = 20000): Promise<string | null> {
  if (typeof window === "undefined") return null;
  // Content script sets this on inject; skip quickly when the helper isn't installed.
  if (!extensionBridgeAvailable()) return null;

  const requestId = crypto.randomUUID();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (html: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(html);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as {
        source?: string;
        type?: string;
        requestId?: string;
        result?: ExtResult;
      };
      if (data?.source !== SOURCE_EXT || data.type !== "PROFILE_RESULT") return;
      if (data.requestId !== requestId) return;
      if (data.result?.ok && typeof data.result.html === "string" && data.result.html.length > 200) {
        finish(data.result.html);
        return;
      }
      finish(null);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener("message", onMessage);
    window.postMessage({ source: SOURCE_PAGE, type: "FETCH_PROFILE", username, requestId }, "*");
  });
}

/** Probe once for the extension bridge (content script sets READY). */
export function watchExtensionReady(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const w = window as Window & { __GRID_IG_EXT__?: boolean };
  const onMessage = (event: MessageEvent) => {
    if (event.source !== window) return;
    const data = event.data as { source?: string; type?: string };
    if (data?.source === SOURCE_EXT && data.type === "READY") {
      w.__GRID_IG_EXT__ = true;
    }
  };
  window.addEventListener("message", onMessage);
  // Re-announce request in case the content script loaded first.
  window.postMessage({ source: SOURCE_PAGE, type: "PING" }, "*");
  return () => window.removeEventListener("message", onMessage);
}

export async function fetchPublicViaClient(username: string): Promise<AdapterResult | null> {
  const html = await fetchHtmlViaExtension(username);
  if (!html) return null;

  const res = await fetch("/api/instagram/parse", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ username, html }),
  });
  if (!res.ok) return null;
  const parsed = parseResponse(await res.json());
  return parsed.ok ? parsed : parsed;
}
