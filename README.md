# CodeCheck ($0/Month Coupon PWA)

Fast, minimalist, mobile-first Progressive Web App (PWA) designed to run for **$0/month** on **Vercel Hobby + Supabase Free** (or Netlify Free). Aggregates live coupon codes from 4 free open sources, extracts structured codes & expiry dates via a 2-stage regex + free LLM pipeline, and provides a clutter-free checkout companion.

## Live Demo
- **Production PWA:** https://codecheck-pwa.netlify.app

## Features

- **$0/Month Infrastructure:**
  - `vercel.json` runs `GET /api/sync` **once per day (`0 12 * * *`)** — stays within Vercel Hobby's 1x/day cron limit and keeps Supabase Free from pausing after 7 days of inactivity.
  - Header **Refresh** button calls `POST /api/sync/manual` on demand (5-minute cooldown).
- **4 Free Multi-Source Providers (`src/lib/providers/`):**
  1. **DiscountDB Open API** (`db.joinsyrup.com/api/v1`) — on-demand per-store lookup cached 6 hours in PostgreSQL; fails silently on timeout/rate-limit.
  2. **RedFlagDeals JSON + RSS (Canada)** — primary `rfd-fyi.pages.dev/topics.json` with automatic fallback to `forums.redflagdeals.com/feed/forum/9`.
  3. **DealNews + Custom RSS (US/Global)** — DealNews RSS + any comma-separated `EXTRA_RSS_FEEDS`.
  4. **YouTube Creator Codes** — optional (`YOUTUBE_API_KEY`), capped at ≤5 `search.list` calls + 1 batched `videos.list` call (up to 50 IDs) per sync.
- **Two-Stage Code & Expiry Extractor (`src/lib/extractor/`):**
  - **Stage 1:** Fast regex pre-parser for promo codes, `%`/`$` discounts, min spend, max cap, and expiry dates.
  - **Stage 2:** Batched OpenAI-compatible free LLM extractor (Groq / OpenRouter `:free`) with automatic fallback to Stage 1 if unset or HTTP 429.
- **Mobile-First PWA & Checkout Tools:**
  - **Codes Only** toggle (ON by default), **Session "Tried" Memory** (30-min TTL), collapsible **Details** (Terms + original source link), and **Return-to-App Feedback Loop** (`visibilitychange`) with auto-demotion below 40% after 5+ votes.
  - **Store Page Power Tools:** **Cart-Total Savings Ranker** (`Cart total: $___` filters by `min_spend`, computes exact `$` savings respecting `max_discount`, re-sorts), **Cashback & Stacking** bar, **Recently Expired (May Still Work)** drawer, and **1-Tap Reddit (30d) / RedFlagDeals (30d)** fallback search.
  - **Share-to-Check (`Web Share Target`):** Share any shopping URL from your phone browser to CodeCheck (`/share`) to jump straight to that store's codes or 1-tap community search.
  - **Offline Cache & Expiry Alerts:** Service worker (`public/sw.js`) caches app shell + read-only feeds; optional 24h Web Push expiry alerts in `Saved`.

---

## $0/Month Deployment Guide (Vercel Hobby + Supabase Free)

### 1. Create a Free Supabase Database
1. Sign up at [supabase.com](https://supabase.com) and create a Free-tier project.
2. Copy the PostgreSQL connection string (`Settings -> Database -> Connection string -> URI`).
3. Apply the schema via Prisma OR paste [`prisma/schema.sql`](prisma/schema.sql) directly into the Supabase SQL Editor:
   ```bash
   bun install
   bun run db:generate
   bun run db:push
   bun run db:seed
   ```

### 2. Deploy to Vercel Hobby ($0/mo)
1. Import `https://github.com/sourav5360/codecheck` in [vercel.com](https://vercel.com).
2. Add environment variables from [`.env.example`](.env.example):
   - **Required for persistent DB:** `DATABASE_URL`, `CRON_SECRET`
   - **Optional free LLM extractor:** `LLM_BASE_URL` (e.g., `https://api.groq.com/openai/v1`), `LLM_API_KEY`, `LLM_MODEL`
   - **Optional YouTube codes:** `YOUTUBE_API_KEY`
   - **Optional Web Push:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
3. Deploy! `vercel.json` automatically enables the daily `0 12 * * *` sync cron.

### 3. Automated Background Deal Sync (GitHub Actions — $0/mo)
CodeCheck includes a zero-dependency Node 20 pipeline ([`scripts/auto-sync.mjs`](scripts/auto-sync.mjs)) and workflow ([`.github/workflows/sync-deals.yml`](.github/workflows/sync-deals.yml)) that runs every 6 hours to sync Shopify brand markdowns, Amazon.ca price drops, RedFlagDeals, Slickdeals, SmartCanucks, and an optional Apify dataset directly into Supabase:

1. **Apply the migration:** Run [`supabase/migrations/20261215_add_is_shopify_and_prices.sql`](supabase/migrations/20261215_add_is_shopify_and_prices.sql) in the Supabase SQL Editor (adds `stores.is_shopify`, `coupons.sale_price`, `coupons.original_price`, and verifies the `(store_id, normalized_code)` unique index).
2. **Add GitHub Secrets:** In your GitHub repo go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   - `SUPABASE_URL` (e.g., `https://<project-ref>.supabase.co`)
   - `SUPABASE_SERVICE_ROLE_KEY` *(server/Actions only — never expose to the client)*
   - *(Optional)* `APIFY_TOKEN` and `APIFY_ACTOR_ID`
3. **Trigger manually:** Open the **Actions** tab → select **CodeCheck Auto-Sync** → click **Run workflow** to verify the first sync immediately (or test locally with `bun run sync:auto -- --dry-run`).

### 4. Local Development
```bash
bun install
cp .env.example .env
bun run dev
```
Open [http://localhost:3000](http://localhost:3000). Without `DATABASE_URL`, CodeCheck automatically runs in zero-config demo mode with 48 seeded CA/US/Global coupons.
