"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Pin,
} from "lucide-react";
import type { CouponDTO, StoreDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";

interface StoreDetailViewProps {
  store: StoreDTO;
  initialActiveCoupons: CouponDTO[];
  initialExpiredCoupons: CouponDTO[];
}

export function StoreDetailView({
  store,
  initialActiveCoupons,
  initialExpiredCoupons,
}: StoreDetailViewProps) {
  const { isStorePinned, togglePinnedStore, subscribeCouponUpdate } = useApp();
  const [activeCoupons, setActiveCoupons] = useState(initialActiveCoupons);
  const [expiredCoupons, setExpiredCoupons] = useState(initialExpiredCoupons);
  const [showExpired, setShowExpired] = useState(false);

  const pinned = isStorePinned(store.domain);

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
        <section className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/90">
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
        </section>

        {/* Active Codes */}
        <section className="mt-4 space-y-3" aria-label="Active coupons">
          {activeCoupons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
              No active codes for {store.name} right now.
            </div>
          ) : (
            activeCoupons.map((coupon) => (
              <CouponCard key={coupon.id} coupon={coupon} hideStoreLink />
            ))
          )}
        </section>

        {/* Collapsed Recently Expired Accordion */}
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
      </main>
    </>
  );
}
