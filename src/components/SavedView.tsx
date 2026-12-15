"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, ChevronRight, Pin } from "lucide-react";
import type { CouponDTO, StoreDTO } from "@/lib/types";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";

interface SavedViewProps {
  allCoupons: CouponDTO[];
  allStores: StoreDTO[];
}

export function SavedView({ allCoupons, allStores }: SavedViewProps) {
  const {
    savedCouponIds,
    pinnedStoreDomains,
    togglePinnedStore,
    subscribeCouponUpdate,
  } = useApp();

  const [coupons, setCoupons] = useState(allCoupons);

  useEffect(() => {
    return subscribeCouponUpdate((updated, demoted) => {
      setCoupons((prev) =>
        demoted
          ? prev.filter((c) => c.id !== updated.id)
          : prev.map((c) => (c.id === updated.id ? updated : c))
      );
    });
  }, [subscribeCouponUpdate]);

  const pinnedStores = allStores.filter((s) =>
    pinnedStoreDomains.includes(s.domain.toLowerCase())
  );
  const bookmarkedCoupons = coupons.filter((c) => savedCouponIds.includes(c.id));

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl space-y-6 px-3.5 pt-4">
        <div>
          <h1 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
            Saved
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Stored locally on this device. No account required.
          </p>
        </div>

        {/* Pinned Stores */}
        <section>
          <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Pin className="h-3.5 w-3.5" />
            Pinned Stores ({pinnedStores.length})
          </h2>

          {pinnedStores.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Pin your favorite stores from the{" "}
                <Link
                  href="/stores"
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Stores
                </Link>{" "}
                tab for 1-tap access before checkout.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pinnedStores.map((store) => (
                <div
                  key={store.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/90"
                >
                  <Link
                    href={`/stores/${encodeURIComponent(store.domain)}`}
                    className="flex min-w-0 flex-1 items-center gap-2.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                      {store.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {store.name}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {store.activeCouponCount ?? 0} active codes
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => togglePinnedStore(store.domain)}
                      aria-label={`Unpin ${store.name}`}
                      className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                    >
                      <Pin className="h-4 w-4" fill="currentColor" />
                    </button>
                    <Link
                      href={`/stores/${encodeURIComponent(store.domain)}`}
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bookmarked Codes */}
        <section>
          <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Bookmark className="h-3.5 w-3.5" />
            Bookmarked Codes ({bookmarkedCoupons.length})
          </h2>

          {bookmarkedCoupons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tap the bookmark icon on any code in{" "}
                <Link
                  href="/"
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Browse
                </Link>{" "}
                to save it here for checkout.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bookmarkedCoupons.map((coupon) => (
                <CouponCard key={coupon.id} coupon={coupon} />
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
