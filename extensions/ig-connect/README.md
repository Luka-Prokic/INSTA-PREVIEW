# GRID Instagram Connect (browser helper)

Instagram blocks Vercel’s datacenter IPs. This tiny extension fetches public profile HTML **from your browser connection**, then GRID parses it. Connect UX stays the same.

## Install (Chrome / Edge / Brave)

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → choose this folder (`extensions/ig-connect`)
4. Reload `https://instagram-lemon.vercel.app` (or local GRID)
5. Reload this extension after updates (Extensions → refresh icon on GRID Instagram Connect)
6. Reload `https://instagram-lemon.vercel.app` (or local GRID)
7. Use **Connect profile** as usual

The helper warms a session, prefers Googlebot HTML (includes grid media on residential IPs), and also tries `web_profile_info` for the post/Reel list.

No accounts, no tokens, no extra clicks after install.
