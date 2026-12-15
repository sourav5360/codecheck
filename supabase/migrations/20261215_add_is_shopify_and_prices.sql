-- Migration: Add is_shopify flag to stores and sale_price/original_price columns to coupons
-- Safe to run multiple times (idempotent) in Supabase SQL Editor.

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS is_shopify BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_stores_is_shopify ON stores(is_shopify) WHERE is_shopify = TRUE;

ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS sale_price DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS original_price DOUBLE PRECISION;

-- Ensure unique constraint on (store_id, normalized_code) exists for REST upserts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'coupons_store_normalized_code_key'
  ) THEN
    ALTER TABLE coupons
      ADD CONSTRAINT coupons_store_normalized_code_key UNIQUE (store_id, normalized_code);
  END IF;
END $$;
