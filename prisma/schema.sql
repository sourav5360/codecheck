-- CodeCheck PostgreSQL Schema (Compatible with Supabase & vanilla PostgreSQL)
-- Includes deduplication unique index on (store_id, normalized_code) and expiry/filtering indexes.

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL DEFAULT 'Global',
  logo_url TEXT,
  store_url TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stores_region ON stores(region);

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
  title TEXT NOT NULL,
  terms TEXT,
  discount_type TEXT NOT NULL, -- 'percent' | 'fixed' | 'free_shipping' | 'bogo' | 'deal'
  discount_value DOUBLE PRECISION,
  min_spend DOUBLE PRECISION,
  is_sitewide BOOLEAN NOT NULL DEFAULT FALSE,
  new_users_only BOOLEAN NOT NULL DEFAULT FALSE,
  region TEXT NOT NULL DEFAULT 'Global', -- 'CA' | 'US' | 'Global'
  url TEXT,
  source_network TEXT NOT NULL DEFAULT 'seed',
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
CREATE INDEX IF NOT EXISTS idx_coupons_last_verified_at ON coupons(last_verified_at);

CREATE TABLE IF NOT EXISTS verification_logs (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  worked BOOLEAN NOT NULL,
  failure_reason TEXT, -- 'expired' | 'min_spend' | 'invalid'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_logs_coupon_created ON verification_logs(coupon_id, created_at DESC);
