(() => {
  const SOURCE_PAGE = "grid-ig";
  const SOURCE_EXT = "grid-ig-ext";

  window.__GRID_IG_EXT__ = true;
  window.postMessage({ source: SOURCE_EXT, type: "READY" }, "*");

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== SOURCE_PAGE) return;

    if (data.type === "PING") {
      window.postMessage({ source: SOURCE_EXT, type: "READY" }, "*");
      return;
    }

    if (data.type !== "FETCH_PROFILE") return;

    const requestId = data.requestId;
    const username = data.username;

    chrome.runtime.sendMessage(
      { type: "GRID_FETCH_PROFILE", username },
      (response) => {
        const err = chrome.runtime.lastError;
        window.postMessage(
          {
            source: SOURCE_EXT,
            type: "PROFILE_RESULT",
            requestId,
            result: err
              ? { ok: false, message: err.message || "Extension bridge failed." }
              : response,
          },
          "*",
        );
      },
    );
  });
})();
