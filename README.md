# INSTA PREVIEW (GRID)

Browser Instagram grid builder: enter any public `@username` to preview Mobile and Desktop layouts, then plan unpublished posts/Reels locally. An Instagram access token is optional (richer import for your own Business/Creator account).

## Setup

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) (or the port shown in the terminal).

1. Click **Connect profile**
2. Enter a public `@username` and **Load profile** - or use **Plan without API** / **Edit profile** for manual fields
3. Optionally paste an access token under **Advanced** for a fuller own-account Graph import ([docs/IMPORT.md](docs/IMPORT.md))
4. Add planned posts/Reels in the sidebar - Mobile and Desktop previews update locally

## Stack

- Next.js 15 + TypeScript + React 19
- App chrome: vendored CAKA-CMS `@caka/admin`
- Instagram preview: separate CSS (not admin tokens)
- Public profile fetch (username) + optional Instagram Login API (token in the browser)
- IndexedDB for credentials, planned content, and cached media
- Share links: local `.data/shares` in dev, [Vercel Blob](https://vercel.com/docs/storage/vercel-blob) in production

## Deploy (Vercel)

1. Push the repo and import the project in Vercel (**Framework: Next.js**, **Install: pnpm**).
2. Create a **Blob** store on the project so share links work (`BLOB_READ_WRITE_TOKEN` is set for you).
3. Do **not** set `INSTAGRAM_TOKENS` for multi-user hosting - public username import needs no server token; optional visitor tokens stay in the browser.
4. Deploy, then smoke-test: connect a profile → add content → **Copy share link** → open the public share URL.

Public Instagram scraping is best-effort from Vercel IPs (throttling / soft blocks). Use **Edit profile** / manual planning, or a Graph token for your own Business/Creator account, when import fails. Details: [docs/IMPORT.md](docs/IMPORT.md).

### Env reference

Copy `.env.example` for local overrides. Production only needs Blob (via the Vercel UI).

## Scripts

```bash
pnpm dev        # local server
pnpm build      # production build
pnpm start      # serve .next
pnpm typecheck  # tsc --noEmit
pnpm test       # vitest
```
