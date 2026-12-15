-- CodeCheck PostgreSQL Schema for Supabase Free ($0/mo)
-- Includes deduplication unique index on (store_id, normalized_code), sync tracking, and Web Push alerts.

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL DEFAULT 'Global',
  category TEXT NOT NULL DEFAULT 'electronics',
  logo_url TEXT,
  store_url TEXT NOT NULL,
  cashback_portals_json TEXT,
  stacking_note TEXT,
  discount_tip TEXT,
  is_shopify BOOLEAN NOT NULL DEFAULT FALSE,
  last_external_fetch_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_stores_region ON stores(region);
CREATE INDEX IF NOT EXISTS idx_stores_category ON stores(category);

CREATE TABLE IF NOT EXISTS store_perks (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  perk_type TEXT NOT NULL, -- 'student' | 'email_signup' | 'sms_signup' | 'first_app' | 'membership_epp' | 'birthday'
  provider TEXT NOT NULL DEFAULT 'Direct',
  discount_summary TEXT NOT NULL,
  claim_url TEXT NOT NULL,
  stackable_note TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT store_perks_unique_key UNIQUE (store_id, perk_type, provider)
);

CREATE INDEX IF NOT EXISTS idx_store_perks_store ON store_perks(store_id);
CREATE INDEX IF NOT EXISTS idx_store_perks_type ON store_perks(perk_type);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  normalized_code TEXT NOT NULL,
  offer_type TEXT NOT NULL DEFAULT 'code', -- 'code' | 'deal'
  title TEXT NOT NULL,
  terms TEXT,
  discount_type TEXT NOT NULL, -- 'percent' | 'fixed' | 'free_ship' | 'bogo'
  discount_value DOUBLE PRECISION,
  max_discount DOUBLE PRECISION,
  min_spend DOUBLE PRECISION,
  is_sitewide BOOLEAN NOT NULL DEFAULT FALSE,
  new_users_only BOOLEAN NOT NULL DEFAULT FALSE,
  is_app_exclusive BOOLEAN NOT NULL DEFAULT FALSE,
  region TEXT NOT NULL DEFAULT 'Global', -- 'CA' | 'US' | 'Global'
  url TEXT,
  product_name TEXT,
  product_url TEXT,
  product_image_url TEXT,
  sale_price DOUBLE PRECISION,
  original_price DOUBLE PRECISION,
  source_name TEXT NOT NULL DEFAULT 'manual', -- 'discountdb' | 'rfd' | 'dealnews' | 'youtube' | 'manual' | 'email' | 'seed'
  source_url TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  is_ongoing BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'expired' | 'suspended' | 'demoted' | 'pending'
  success_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coupons_store_normalized_code_key UNIQUE (store_id, normalized_code)
);

CREATE INDEX IF NOT EXISTS idx_coupons_status_end_date ON coupons(status, end_date);
CREATE INDEX IF NOT EXISTS idx_coupons_region_status ON coupons(region, status);
CREATE INDEX IF NOT EXISTS idx_coupons_category_id ON coupons(category_id);
CREATE INDEX IF NOT EXISTS idx_coupons_offer_type_status ON coupons(offer_type, status);
CREATE INDEX IF NOT EXISTS idx_coupons_last_verified_at ON coupons(last_verified_at);

CREATE TABLE IF NOT EXISTS sync_items (
  id TEXT PRIMARY KEY,
  source_guid TEXT NOT NULL UNIQUE,
  source_name TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_items_source ON sync_items(source_name, processed_at DESC);

CREATE TABLE IF NOT EXISTS sync_runs (
  id TEXT PRIMARY KEY,
  trigger_type TEXT NOT NULL, -- 'cron' | 'manual'
  items_fetched INTEGER NOT NULL DEFAULT 0,
  codes_added INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_runs_created ON sync_runs(created_at DESC);

CREATE TABLE IF NOT EXISTS verification_logs (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  worked BOOLEAN NOT NULL,
  failure_reason TEXT, -- 'expired' | 'min_spend' | 'invalid'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_logs_coupon_created ON verification_logs(coupon_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watchlists (
  id TEXT PRIMARY KEY,
  keyword TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'Global',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watchlists_keyword ON watchlists(keyword);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  coupon_id TEXT REFERENCES coupons(id) ON DELETE CASCADE,
  notify_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  is_watchlist_subscriber BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT push_sub_endpoint_coupon_key UNIQUE (endpoint, coupon_id)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_notify ON push_subscriptions(notify_at, sent_at);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_watchlist ON push_subscriptions(is_watchlist_subscriber);

CREATE TABLE IF NOT EXISTS product_search_cache (
  id TEXT PRIMARY KEY,
  query_key TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL DEFAULT 'CA',
  provider TEXT NOT NULL DEFAULT 'serpapi',
  results_json TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_search_cache_expires ON product_search_cache(expires_at);

CREATE TABLE IF NOT EXISTS flyer_cache (
  id TEXT PRIMARY KEY,
  postal_code TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  results_json TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT flyer_cache_postal_key UNIQUE (postal_code, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_flyer_cache_expires ON flyer_cache(expires_at);

CREATE TABLE IF NOT EXISTS price_watches (
  id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  query TEXT NOT NULL,
  product_url TEXT,
  target_price DOUBLE PRECISION NOT NULL,
  last_seen_price DOUBLE PRECISION,
  region TEXT NOT NULL DEFAULT 'CA',
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_watches_created ON price_watches(created_at DESC);
