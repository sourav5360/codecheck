# CodeCheck

Fast, minimalist, mobile-first Progressive Web App (PWA) for verified coupon codes with live expiry tracking. No ads, no pop-ups, no fake "reveal code" modals, and no account required.

## Features

- **Mobile-First PWA:** Built-in Next.js Web App Manifest (`src/app/manifest.ts`) with `display: "standalone"`, 192x192 & 512x512 icons, iOS/Android safe-area styling, service worker (`public/sw.js`), and Light/Dark mode.
- **Clutter-Free Scannable Cards (Max 5 Data Points):** Discount badge, Store + 1-line title, max 2 eligibility pills, trust & 3-state expiry line, and 1-tap `Copy Code` -> `Copied ✓` action row with collapsible `Terms`.
- **3-State Expiry System:**
  - `>48h remaining`: Exact date (`Expires Dec 31, 2026`)
  - `<48h remaining`: Live amber/red countdown (`Ends in 5h 20m`)
  - `No end date`: Explicit label (`Ongoing · Checked daily`)
  - Auto-excludes expired codes from active feeds (`end_date IS NULL OR end_date > NOW()`) and places recently expired codes in a collapsed **"Recently Expired (May Still Work)"** accordion on individual store pages.
- **Standalone Verification Engine:**
  - Smart return-to-app feedback prompt (`visibilitychange` + inline card bar): *"Did `SAVE20` work?"* with `[Yes]` / `[No]` and 1-tap failure reasons (`Expired`, `Min. spend`, `Invalid`).
  - Automatic demotion of codes that drop below **40% success after 5+ votes**.
  - Incremental feed sync (`new`, `updated`, `suspended`) with `(store_id, normalized_code)` deduplication.
- **Zero-Login Personalization:** Pinned stores and bookmarked codes stored locally in `localStorage`.

---

## Quick Start (Local Development)

### 1. Install Dependencies

```bash
bun install
# or: npm install
```

### 2. Configure Environment (Optional for Demo Mode)

```bash
cp .env.example .env
```

- **Instant Demo Mode:** If `DATABASE_URL` is left unset, CodeCheck automatically boots with an in-memory repository seeded with **60 realistic coupons across 16 CA/US/Global stores and all 8 categories** — fully supporting search, filters, voting, auto-demotion, code submission, and feed sync out of the box.
- **PostgreSQL Mode (Recommended for Production / Supabase):** Set `DATABASE_URL` in `.env`, then push the schema and run the seed script:

```bash
bun run db:generate
bun run db:push
bun run db:seed
```

> A standalone SQL version of the schema is also included at [`prisma/schema.sql`](prisma/schema.sql) for direct import into the Supabase SQL Editor.

### 3. Run the App

```bash
bun run dev
# or: npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Plugging In a Live Coupon API Key

CodeCheck uses a modular `CouponProvider` adapter interface (`src/lib/providers/types.ts`) with two built-in adapters:

1. `MockSeedAdapter` (`src/lib/providers/mock-seed-adapter.ts`) — default when no API key is configured.
2. `LiveFeedAdapter` (`src/lib/providers/live-feed-adapter.ts`) — standardized JSON adapter compatible with **LinkMyDeals** and **CouponAPI.org** fields (`store`, `title`, `code`, `offer_type`, `categories`, `region`, `terms`, `url`, `start_date`, `end_date`, `status`).

### Steps to Enable Live Feed Sync

1. Add your provider credentials to `.env` (or Vercel Project Environment Variables):
   ```env
   COUPON_FEED_API_URL="https://feed.linkmydeals.com/getOffers/"
   COUPON_FEED_API_KEY="your_api_key_here"
   COUPON_FEED_PROVIDER_NAME="linkmydeals"
   CRON_SECRET="a_strong_random_secret"
   ```
2. Trigger a manual sync:
   ```bash
   curl -X POST http://localhost:3000/api/sync \
     -H "Authorization: Bearer $CRON_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"source": "live"}'
   ```
3. You can also push incremental offer batches directly to `POST /api/sync`:
   ```json
   {
     "provider": "partner-webhook",
     "offers": [
       {
         "store": "Best Buy Canada",
         "store_domain": "bestbuy.ca",
         "title": "15% off audio accessories",
         "code": "AUDIO15CA",
         "status": "suspended"
       }
     ]
   }
   ```
   Offers with `"status": "suspended"` are immediately removed from active feeds.

---

## Deploying to Vercel

1. Push this repository to GitHub and import into Vercel.
2. Set `DATABASE_URL` (e.g., Supabase or Neon PostgreSQL) and optionally `COUPON_FEED_API_URL`, `COUPON_FEED_API_KEY`, and `CRON_SECRET`.
3. `vercel.json` automatically schedules a Vercel Cron job (`0 */6 * * *`) to hit `/api/sync` every 6 hours to pull incremental feed updates and archive expired codes.

---

## API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/coupons` | `GET` | Search & filter active coupons (`q`, `region`, `category`, `sort`, `expiring48h`, `storeDomain`) |
| `/api/coupons/[id]/verify` | `POST` | Submit worked/failed vote (`{ worked, failureReason }`) with live auto-demotion |
| `/api/submissions` | `POST` | Submit a community coupon code (enters `pending` state) |
| `/api/stores` | `GET` | List stores with active coupon counts (`region`) |
| `/api/stores/[domain]` | `GET` | Get store details, active codes, and recently expired codes |
| `/api/sync` | `GET` / `POST` | Run incremental feed sync (`new`, `updated`, `suspended`) and archive expired codes |
