"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Award, ChevronRight, ExternalLink, Flame, Newspaper, SlidersHorizontal, Tag } from "lucide-react";
import {
  CATEGORIES_LIST,
  FOOD_SUBCATEGORIES,
  type CouponDTO,
  type FlyerItemDTO,
  type SortOption,
  type StoreWithPerksDTO,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";
import { FlyerItemCard } from "./FlyerItemCard";
import { FallbackSearchCard } from "./FallbackSearchCard";
import { SocialScanPanel } from "./SocialScanPanel";
import { ResolveBrandCard } from "./ResolveBrandCard";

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
  const { region, postalCode, isPerkEligible, subscribeCouponUpdate, subscribeSyncComplete } = useApp();
  const [coupons, setCoupons] = useState<CouponDTO[]>(initialCoupons);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [foodSub, setFoodSub] = useState<
    "all" | "delivery-apps" | "pizza-fast-food" | "meal-kits"
  >("all");
  const [offerMode, setOfferMode] = useState<"all" | "codes" | "amazon_drops">("all");
  const [showFlyers, setShowFlyers] = useState<boolean>(false);
  const [showEasyPerks, setShowEasyPerks] = useState<boolean>(false);
  const [perkStores, setPerkStores] = useState<StoreWithPerksDTO[]>([]);
  const [loadingPerks, setLoadingPerks] = useState<boolean>(false);
  const [flyerItems, setFlyerItems] = useState<FlyerItemDTO[]>([]);
  const [loadingFlyers, setLoadingFlyers] = useState<boolean>(false);
  const [sort, setSort] = useState<SortOption>("best_verified");
  const [expiring48h, setExpiring48h] = useState(false);
  const [loading, setLoading] = useState(false);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (!showEasyPerks) return;
    const controller = new AbortController();
    setLoadingPerks(true);
    const params = new URLSearchParams({ region, category: selectedCategory });
    fetch(`/api/perks?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) setPerkStores(data.items);
      })
      .catch(() => undefined)
      .finally(() => setLoadingPerks(false));
    return () => controller.abort();
  }, [showEasyPerks, region, selectedCategory]);

  useEffect(() => {
    if (!showFlyers) return;
    const controller = new AbortController();
    setLoadingFlyers(true);
    const params = new URLSearchParams({ postalCode });
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (searchQuery.trim()) {
      params.set("q", searchQuery.trim());
    }

    const endpoint = searchQuery.trim()
      ? `/api/flyers/search?${params.toString()}`
      : `/api/flyers?${params.toString()}`;

    fetch(endpoint, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) setFlyerItems(data.items);
      })
      .catch(() => undefined)
      .finally(() => setLoadingFlyers(false));

    return () => controller.abort();
  }, [showFlyers, postalCode, selectedCategory, searchQuery]);

  const fetchFeed = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        params.set("region", region);
        if (selectedCategory !== "all") params.set("category", selectedCategory);
        params.set("offerMode", offerMode);
        params.set("sort", sort);
        if (expiring48h) params.set("expiring48h", "true");

        const res = await fetch(`/api/coupons?${params.toString()}`, { signal });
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
    },
    [searchQuery, region, selectedCategory, offerMode, sort, expiring48h]
  );

  useEffect(() => {
    return subscribeCouponUpdate((updated, demoted) => {
      setCoupons((prev) =>
        demoted
          ? prev.filter((c) => c.id !== updated.id)
          : prev.map((c) => (c.id === updated.id ? updated : c))
      );
    });
  }, [subscribeCouponUpdate]);

  useEffect(() => {
    return subscribeSyncComplete(() => {
      fetchFeed();
    });
  }, [subscribeSyncComplete, fetchFeed]);

  useEffect(() => {
    if (
      isFirstRender.current &&
      region === "Global" &&
      !searchQuery &&
      selectedCategory === "all" &&
      offerMode === "all" &&
      sort === "best_verified" &&
      !expiring48h
    ) {
      isFirstRender.current = false;
      return;
    }
    isFirstRender.current = false;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchFeed(controller.signal);
    }, searchQuery ? 180 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchFeed, region, searchQuery, selectedCategory, offerMode, sort, expiring48h]);

  const displayedCoupons =
    selectedCategory === "food-delivery" && foodSub !== "all"
      ? coupons.filter((c) => {
          const hay = `${c.store.name} ${c.store.domain} ${c.title}`.toLowerCase();
          if (foodSub === "delivery-apps") {
            return /uber\s*eats|doordash|skip|instacart/.test(hay);
          }
          if (foodSub === "pizza-fast-food") {
            return /domino|pizza|popeyes|harvey|a&w|subway|kfc|burger|chicken/.test(hay);
          }
          if (foodSub === "meal-kits") {
            return /hellofresh|goodfood|chefs\s*plate|meal\s*kit/.test(hay);
          }
          return true;
        })
      : coupons;

  return (
    <>
      <TopBar
        showSearch
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search store, domain, or code..."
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
              onClick={() => {
                setSelectedCategory(cat.slug);
                if (cat.slug !== "food-delivery") setFoodSub("all");
              }}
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

        {/* Dedicated Food & Delivery Sub-Pills */}
        {selectedCategory === "food-delivery" && !showFlyers && (
          <div className="no-scrollbar -mx-3.5 mb-2 flex items-center gap-1.5 overflow-x-auto px-3.5">
            {FOOD_SUBCATEGORIES.map((sub) => (
              <button
                key={sub.slug}
                type="button"
                onClick={() => setFoodSub(sub.slug)}
                className={cn(
                  "shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  foodSub === sub.slug
                    ? "bg-emerald-600 text-white"
                    : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                )}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}

        {/* Compact Filter Bar */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Weekly Flyers Pill */}
            <button
              type="button"
              aria-pressed={showFlyers}
              onClick={() => {
                setShowFlyers((v) => !v);
                setShowEasyPerks(false);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                showFlyers
                  ? "border-emerald-500/50 bg-emerald-600 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              )}
            >
              <Newspaper className="h-3.5 w-3.5" />
              Weekly Flyers
            </button>

            {/* Easy Perks Quick Filter Pill */}
            <button
              type="button"
              aria-pressed={showEasyPerks}
              onClick={() => {
                setShowEasyPerks((v) => !v);
                setShowFlyers(false);
              }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                showEasyPerks
                  ? "border-emerald-500/50 bg-emerald-600 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              )}
            >
              <Award className="h-3.5 w-3.5" />
              Easy Perks
            </button>

            {!showFlyers && !showEasyPerks && (
              <>
                {/* 3-Way Segmented Deal Filter: All Deals | Promo Codes | Amazon Drops */}
                <div
                  role="group"
                  aria-label="Deal type filter"
                  className="inline-flex h-8 items-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {(
                    [
                      { value: "all", label: "All Deals" },
                      { value: "codes", label: "Promo Codes" },
                      { value: "amazon_drops", label: "Amazon Drops" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={offerMode === opt.value}
                      onClick={() => setOfferMode(opt.value)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-semibold transition-all",
                        offerMode === opt.value
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <label className="relative inline-flex items-center">
                  <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <select
                    aria-label="Sort coupons"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortOption)}
                    className="h-8 appearance-none rounded-lg border border-zinc-200 bg-white pl-7 pr-6 text-xs font-medium text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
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
                  48h
                </button>
              </>
            )}
          </div>

          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {showFlyers
              ? loadingFlyers
                ? "Loading flyers…"
                : `${flyerItems.length} flyer deals · ${postalCode}`
              : showEasyPerks
                ? loadingPerks
                  ? "Loading perks…"
                  : `${perkStores.filter((ps) => ps.perks.some((p) => isPerkEligible(p))).length} perk stores`
                : loading
                  ? "Updating…"
                  : `${displayedCoupons.length} verified`}
          </span>
        </div>

        {/* Easy Perks Mode vs Weekly Flyers Mode vs Coupon Feed */}
        {showEasyPerks ? (
          <section aria-label="Stores with Easy Perks" className="space-y-2.5">
            {perkStores
              .map((entry) => ({
                ...entry,
                matchingPerks: entry.perks.filter((p) => isPerkEligible(p)),
              }))
              .filter((entry) => {
                if (entry.matchingPerks.length === 0) return false;
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return (
                  entry.store.name.toLowerCase().includes(q) ||
                  entry.store.domain.toLowerCase().includes(q)
                );
              })
              .map(({ store, matchingPerks }) => (
                <Link
                  key={store.id}
                  href={`/stores/${encodeURIComponent(store.slug)}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-emerald-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-emerald-800"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                      {store.name}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {matchingPerks.slice(0, 3).map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        >
                          {p.perkType === "student"
                            ? `🎓 ${p.provider}: `
                            : p.perkType === "email_signup" || p.perkType === "sms_signup"
                              ? "✉️ "
                              : p.perkType === "first_app"
                                ? "📱 "
                                : p.perkType === "birthday"
                                  ? "🎂 "
                                  : "🏢 "}
                          {p.discountSummary}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                </Link>
              ))}
          </section>
        ) : showFlyers ? (
          flyerItems.length === 0 && !loadingFlyers ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
              No local weekly flyer items found for {postalCode}. Try another category or postal code.
            </div>
          ) : (
            <section aria-label="Local weekly flyer deals" className="space-y-3">
              {flyerItems.map((item) => (
                <FlyerItemCard key={item.id} item={item} />
              ))}
            </section>
          )
        ) : displayedCoupons.length === 0 ? (
          <div>
            {searchQuery.trim().length >= 2 && (
              <ResolveBrandCard query={searchQuery} />
            )}
            <FallbackSearchCard
              query={searchQuery.trim() || (selectedCategory !== "all" ? selectedCategory : "online stores")}
              onReset={() => {
                setSearchQuery("");
                setSelectedCategory("all");
                setFoodSub("all");
                setExpiring48h(false);
                setOfferMode("all");
              }}
            />
          </div>
        ) : (
          <section aria-label="Active coupon codes" className="space-y-3">
            {offerMode === "amazon_drops" && (
              <a
                href="https://www.amazon.ca/coupons"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs font-semibold text-amber-950 transition hover:bg-amber-100/80 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-950/50"
              >
                <span className="flex items-center gap-2">
                  <Tag className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  Browse All Amazon.ca Clippable Coupons →
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
              </a>
            )}
            {selectedCategory === "food-delivery" && (
              <SocialScanPanel
                storeName={
                  foodSub === "delivery-apps"
                    ? "Uber Eats DoorDash"
                    : foodSub === "pizza-fast-food"
                      ? "Dominos Popeyes"
                      : foodSub === "meal-kits"
                        ? "HelloFresh"
                        : "Uber Eats"
                }
              />
            )}
            {displayedCoupons.map((coupon) => (
              <CouponCard key={coupon.id} coupon={coupon} />
            ))}
          </section>
        )}
      </main>
    </>
  );
}
