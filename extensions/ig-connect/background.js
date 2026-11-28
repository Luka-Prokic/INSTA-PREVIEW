const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const GOOGLEBOT_UA = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; SM-S921B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 340.0.0.36.90 Android (34/14; 480dpi; 1080x2340; samsung; SM-S921B; e1s; s5e9945; en_US; 629151101)";

async function fetchText(url, headers) {
  const res = await fetch(url, { redirect: "follow", credentials: "omit", headers });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function warmInstagram() {
  try {
    await fetchText("https://www.instagram.com/", {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "User-Agent": BROWSER_UA,
    });
  } catch {
    // continue cold
  }
}

async function fetchProfileHtml(username, ua) {
  return fetchText(`https://www.instagram.com/${encodeURIComponent(username)}/`, {
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "User-Agent": ua,
  });
}

async function fetchWebProfileInfo(username) {
  const attempts = [
    { host: "i.instagram.com", appId: "3419628305025917", ua: ANDROID_UA },
    { host: "www.instagram.com", appId: "3419628305025917", ua: ANDROID_UA },
    { host: "www.instagram.com", appId: "936619743392459", ua: BROWSER_UA },
  ];
  for (const attempt of attempts) {
    try {
      const url = `https://${attempt.host}/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`;
      const res = await fetch(url, {
        redirect: "follow",
        credentials: "omit",
        headers: {
          Accept: "*/*",
          "Accept-Language": "en-US,en;q=0.9",
          "User-Agent": attempt.ua,
          "X-IG-App-ID": attempt.appId,
          "X-ASBD-ID": "359341",
          "X-Requested-With": "XMLHttpRequest",
          Referer: `https://www.instagram.com/${encodeURIComponent(username)}/`,
        },
      });
      if (!res.ok) continue;
      const json = await res.json();
      const user = json?.data?.user;
      if (user && typeof user === "object") return user;
    } catch {
      // try next
    }
  }
  return null;
}

function scoreHtml(html) {
  let score = 0;
  if (/property="og:title"/i.test(html)) score += 1;
  if (html.includes("follower_count") || html.includes("edge_followed_by")) score += 2;
  if (html.includes("display_uri") || html.includes("display_url")) score += 5;
  if (html.includes("xig_user_by_username")) score += 3;
  if (html.includes("show_lox_redesigned_404_page") && !/property="og:title"/i.test(html)) score -= 5;
  return score;
}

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
      await warmInstagram();

      // Prefer Googlebot HTML on a residential IP - it usually embeds timeline media.
      // Fall back to a normal browser UA page.
      let bestHtml = "";
      let bestScore = -999;
      for (const ua of [GOOGLEBOT_UA, BROWSER_UA]) {
        const page = await fetchProfileHtml(username, ua);
        if (!page.ok) continue;
        const score = scoreHtml(page.text);
        if (score > bestScore) {
          bestScore = score;
          bestHtml = page.text;
        }
        if (score >= 5) break;
      }

      const user = await fetchWebProfileInfo(username);

      if (!bestHtml && !user) {
        sendResponse({ ok: false, message: "Instagram returned no readable profile data." });
        return;
      }

      sendResponse({
        ok: true,
        html: bestHtml || "",
        user: user || undefined,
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
