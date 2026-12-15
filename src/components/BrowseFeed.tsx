"use client";

import { useEffect, useRef, useState } from "react";
import { Flame, SlidersHorizontal } from "lucide-react";
import { CATEGORIES_LIST, type CouponDTO, type SortOption } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";

interface BrowseFeedProps {
  initialCoupons: CouponDTO[];
}

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "best_verified", label: "Best Verified" },
  { value: "highest_discount", label: "Highest Discount" },
  { value: "expiring_soonest", label: "Expiring Soonest" },
  { value: "newest", label: "Newest" },
];

export function BrowseFeed({ initialCoupons }: BrowseFeedProps) {
  const { region, subscribeCouponUpdate } = useApp();
  const [coupons, setCoupons] = useState<CouponDTO[]>(initialCoupons);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sort, setSort] = useState<SortOption>("best_verified");
  const [expiring48h, setExpiring48h] = useState(false);
  const [loading, setLoading] = useState(false);
  const isFirstRender = useRef(true);

  // Live update cards when user votes (or remove if auto-demoted)
  useEffect(() => {
    return subscribeCouponUpdate((updated, demoted) => {
      setCoupons((prev) =>
        demoted
          ? prev.filter((c) => c.id !== updated.id)
          : prev.map((c) => (c.id === updated.id ? updated : c))
      );
    });
  }, [subscribeCouponUpdate]);

  // Fetch filtered coupons from backend API
  useEffect(() => {
    if (
      isFirstRender.current &&
      region === "Global" &&
      !searchQuery &&
      selectedCategory === "all" &&
      sort === "best_verified" &&
      !expiring48h
    ) {
      isFirstRender.current = false;
      return;
    }
    isFirstRender.current = false;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        params.set("region", region);
        if (selectedCategory !== "all") params.set("category", selectedCategory);
        params.set("sort", sort);
        if (expiring48h) params.set("expiring48h", "true");

        const res = await fetch(`/api/coupons?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { coupons: CouponDTO[] };
          setCoupons(data.coupons);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.error("Failed to fetch coupons:", err);
        }
      } finally {
        setLoading(false);
      }
    }, searchQuery ? 160 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, region, selectedCategory, sort, expiring48h]);

  return (
    <>
      <TopBar
        showSearch
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search store, category, or code..."
      />

      <main className="mx-auto max-w-3xl px-3.5 pt-3">
        {/* Single-Row Horizontally Scrollable Category Pills */}
        <div
          role="tablist"
          aria-label="Categories"
          className="no-scrollbar -mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 pb-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              selectedCategory === "all"
                ? "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            )}
          >
            All
          </button>

          {CATEGORIES_LIST.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.slug}
              onClick={() => setSelectedCategory(cat.slug)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                selectedCategory === cat.slug
                  ? "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Compact Filter Bar */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center">
              <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
              <select
                aria-label="Sort coupons"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="h-8 appearance-none rounded-lg border border-zinc-200 bg-white pl-7 pr-7 text-xs font-medium text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              aria-pressed={expiring48h}
              onClick={() => setExpiring48h((v) => !v)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                expiring48h
                  ? "border-amber-500/50 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              )}
            >
              <Flame className="h-3.5 w-3.5" />
              Expiring in 48h
            </button>
          </div>

          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {loading ? "Updating…" : `${coupons.length} verified`}
          </span>
        </div>

        {/* Coupon Feed */}
        {coupons.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              No active codes match your filters
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Try switching region to Global, clearing search, or disabling the 48h filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
                setExpiring48h(false);
              }}
              className="mt-4 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <section aria-label="Active coupon codes" className="space-y-3">
            {coupons.map((coupon) => (
              <CouponCard key={coupon.id} coupon={coupon} />
            ))}
          </section>
        )}
      </main>
    </>
  );
}
