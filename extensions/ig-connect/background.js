chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "GRID_FETCH_PROFILE") return undefined;

  const username = String(message.username || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(username)) {
    sendResponse({ ok: false, message: "Invalid username." });
    return false;
  }

  (async () => {
    try {
      const res = await fetch(`https://www.instagram.com/${encodeURIComponent(username)}/`, {
        redirect: "follow",
        credentials: "omit",
        headers: {
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
      const html = await res.text();
      sendResponse({
        ok: res.ok,
        status: res.status,
        html,
        message: res.ok ? undefined : `Instagram responded ${res.status}.`,
      });
    } catch (error) {
      sendResponse({
        ok: false,
        message: error instanceof Error ? error.message : "Extension fetch failed.",
      });
    }
  })();

  return true;
});
