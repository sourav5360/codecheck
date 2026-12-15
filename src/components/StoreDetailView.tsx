"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calculator,
  ChevronDown,
  ChevronUp,
  Coins,
  ExternalLink,
  History,
  Lightbulb,
  Pin,
  X,
} from "lucide-react";
import type { CouponDTO, StoreDTO, StorePerkDTO } from "@/lib/types";
import { buildFallbackSearchUrls, cn, computeCartSavings } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";
import { FallbackSearchCard } from "./FallbackSearchCard";
import { SocialScanPanel } from "./SocialScanPanel";
import { EasyPerksStrip } from "./EasyPerksStrip";

interface StoreDetailViewProps {
  store: StoreDTO;
  initialActiveCoupons: CouponDTO[];
  initialExpiredCoupons: CouponDTO[];
  perks: StorePerkDTO[];
}

export function StoreDetailView({
  store,
  initialActiveCoupons,
  initialExpiredCoupons,
  perks,
}: StoreDetailViewProps) {
  const { isStorePinned, togglePinnedStore, subscribeCouponUpdate } = useApp();
  const [activeCoupons, setActiveCoupons] = useState(initialActiveCoupons);
  const [expiredCoupons, setExpiredCoupons] = useState(initialExpiredCoupons);
  const [cartTotalInput, setCartTotalInput] = useState("");
  const [showExpired, setShowExpired] = useState(false);

  const pinned = isStorePinned(store.domain);
  const { redditUrl, rfdUrl, xUrl, tiktokUrl } = buildFallbackSearchUrls(store.name);

  useEffect(() => {
    return subscribeCouponUpdate((updated, demoted) => {
      setActiveCoupons((prev) =>
        demoted
          ? prev.filter((c) => c.id !== updated.id)
          : prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setExpiredCoupons((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    });
  }, [subscribeCouponUpdate]);

  const parsedCartTotal = useMemo(() => {
    const val = Number.parseFloat(cartTotalInput);
    return !Number.isNaN(val) && val > 0 ? val : null;
  }, [cartTotalInput]);

  // Cart-Total Savings Ranker: filters ineligible min_spend codes, calculates exact savings, re-sorts
  const rankedCoupons = useMemo(() => {
    if (!parsedCartTotal) {
      return activeCoupons.map((coupon) => ({ coupon, savings: null as number | null }));
    }

    return activeCoupons
      .map((coupon) => {
        const calc = computeCartSavings(coupon, parsedCartTotal);
        return { coupon, eligible: calc.eligible, savings: calc.savings };
      })
      .filter((entry) => entry.eligible)
      .sort((a, b) => {
        if (b.savings !== a.savings) return b.savings - a.savings;
        return b.coupon.successRate - a.coupon.successRate;
      })
      .map(({ coupon, savings }) => ({ coupon, savings }));
  }, [activeCoupons, parsedCartTotal]);

  const hiddenByMinSpend = parsedCartTotal
    ? activeCoupons.length - rankedCoupons.length
    : 0;

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl px-3.5 pt-4">
        <Link
          href="/stores"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All stores
        </Link>

        {/* Store Header */}
        <section className="mt-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-base font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                {store.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                    {store.name}
                  </h1>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {store.region}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {store.domain} · {activeCoupons.length} active verified codes
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => togglePinnedStore(store.domain)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-95",
                  pinned
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                )}
              >
                <Pin className="h-3.5 w-3.5" fill={pinned ? "currentColor" : "none"} />
                {pinned ? "Pinned" : "Pin Store"}
              </button>

              <a
                href={store.storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Shop
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Brand-Specific Discount Strategy Pill */}
          {store.discountTip && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{store.discountTip}</span>
            </div>
          )}

          {/* Cashback & Stacking Single-Line Bar */}
          {(store.cashbackPortals.length > 0 || store.stackingNote) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-zinc-100 pt-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
              <Coins className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {store.cashbackPortals.length > 0 && (
                <span>
                  <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                    Cashback:
                  </strong>{" "}
                  {store.cashbackPortals.join(", ")}
                </span>
              )}
              {store.stackingNote && (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  · {store.stackingNote}
                </span>
              )}
            </div>
          )}

          {/* Easy Perks Strip (filtered by user's local My Perks profile) */}
          <EasyPerksStrip store={store} perks={perks} />

          {/* Zero-Credit Amazon.ca Clippable Coupons Portal Shortcut */}
          {store.domain.toLowerCase() === "amazon.ca" && (
            <a
              href="https://www.amazon.ca/coupons"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100/80 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-950/50"
            >
              <span>Browse All Amazon.ca Clippable Coupons →</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
            </a>
          )}
        </section>

        {/* Cart-Total Savings Ranker (Store Pages Only) */}
        {activeCoupons.length > 0 && (
          <section className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/90">
            <label className="flex flex-1 items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <Calculator className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="shrink-0">Cart total:</span>
              <div className="relative flex-1 max-w-[140px]">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                  $
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={cartTotalInput}
                  onChange={(e) => setCartTotalInput(e.target.value)}
                  placeholder="0.00"
                  aria-label="Cart total in dollars"
                  className="h-8 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-6 pr-6 text-xs font-semibold text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                />
                {cartTotalInput && (
                  <button
                    type="button"
                    aria-label="Clear cart total"
                    onClick={() => setCartTotalInput("")}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </label>

            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {parsedCartTotal
                ? `Sorted by highest savings${hiddenByMinSpend > 0 ? ` · ${hiddenByMinSpend} hidden (min. spend)` : ""}`
                : "Enter total to rank real $ savings"}
            </span>
          </section>
        )}

        {/* Active Codes */}
        <section className="mt-4 space-y-3" aria-label="Active coupons">
          {rankedCoupons.length === 0 ? (
            <FallbackSearchCard
              query={store.name}
              heading={
                parsedCartTotal
                  ? `No codes eligible for a $${parsedCartTotal.toFixed(2)} cart`
                  : `No active codes for ${store.name}`
              }
              onReset={parsedCartTotal ? () => setCartTotalInput("") : undefined}
            />
          ) : (
            rankedCoupons.map(({ coupon, savings }) => (
              <CouponCard
                key={coupon.id}
                coupon={coupon}
                hideStoreLink
                computedSavings={savings}
              />
            ))
          )}
        </section>

        {/* Collapsed Recently Expired Drawer */}
        {expiredCoupons.length > 0 && (
          <section className="mt-6">
            <button
              type="button"
              onClick={() => setShowExpired((v) => !v)}
              aria-expanded={showExpired}
              className="flex w-full items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-left transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:bg-zinc-900"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                <History className="h-4 w-4 text-zinc-500" />
                Recently Expired (May Still Work)
                <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {expiredCoupons.length}
                </span>
              </span>
              {showExpired ? (
                <ChevronUp className="h-4 w-4 text-zinc-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-zinc-500" />
              )}
            </button>

            {showExpired && (
              <div className="mt-3 space-y-3">
                {expiredCoupons.map((coupon) => (
                  <CouponCard
                    key={coupon.id}
                    coupon={coupon}
                    hideStoreLink
                    muted
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* On-Demand Social Media Code Scan (Past 7d, Cached 12h) */}
        <div className="mt-5">
          <SocialScanPanel storeName={store.name} />
        </div>

        {/* Subtle Backup Community Search Links on Populated Store Pages */}
        {rankedCoupons.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 border-t border-zinc-200/70 pt-4 text-xs text-zinc-500 dark:border-zinc-800/70 dark:text-zinc-400">
            <span>Free 1-tap search:</span>
            <a
              href={redditUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              Reddit (30d)
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={rfdUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              RedFlagDeals (30d)
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={xUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              X (7d)
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              TikTok (30d)
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </main>
    </>
  );
}
