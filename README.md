# Disliked — Daily Dislike Index for X

Live at **[disliked.lol](https://disliked.lol)**

A lightweight third-party dislike counter and daily UTC leaderboard for public X (`x.com`) posts, built with React, Vite, Hono, and Cloudflare Workers + D1 SQLite.

## Features
- **Zero-cost post previews**: Paste any public `x.com` or `twitter.com` post URL. Metadata (author, text, photos, multi-photo grids, inline video/GIF streaming, quoted posts, parent context, Community Notes, link cards, and public engagement counts) is fetched server-side (`fxtwitter` → `vxtwitter` → X syndication → oEmbed fallback) and cached in D1.
- **Anonymous dislike voting**: Deduplicated per post via an `HttpOnly` cookie + salted IP hash with atomic D1 counts, toggleable votes, same-origin CSRF protection, and sliding-window IP rate limits.
- **Leaderboards & discovery**: Browse `Daily Top` (UTC), `All-Time`, and `Latest`, search by text/`@handle`/post URL, inspect post detail pages (`/post/:id`) with dynamic OpenGraph cards, open X Web Intents (Reply, Repost, Like, Quote), and explore live `Today's News` and `What's happening` sidebars.
- **Bot protection & moderation**: Cloudflare Turnstile on post submissions and a password-protected `/admin` moderation console backed by signed `HttpOnly` sessions.

## Local Development
```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

## Production Deployment (Cloudflare Workers + D1)
1. Create a D1 database:
   ```bash
   npx wrangler d1 create disliked-db
   ```
2. Update `database_id` (and `routes` / `TURNSTILE_SITE_KEY` / `TURNSTILE_HOSTNAMES`) in `wrangler.jsonc`.
3. Apply migrations remotely:
   ```bash
   npm run db:migrate:remote
   ```
4. Configure Worker secrets:
   ```bash
   npx wrangler secret put VOTER_SALT
   npx wrangler secret put ADMIN_TOKEN
   # Optional — bot protection on post submission:
   npx wrangler secret put TURNSTILE_SECRET_KEY
   # Optional — cached top 20 replies & quotes snapshots via twitterapi.io:
   npx wrangler secret put TWITTERAPI_IO_KEY
   ```
5. Build and deploy:
   ```bash
   npm run deploy
   ```
