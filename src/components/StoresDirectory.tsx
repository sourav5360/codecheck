"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Pin } from "lucide-react";
import {
  STORE_CATEGORIES,
  type StoreCategorySlug,
  type StoreDTO,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { FallbackSearchCard } from "./FallbackSearchCard";
import { ResolveBrandCard } from "./ResolveBrandCard";

interface StoresDirectoryProps {
  initialStores: StoreDTO[];
}

export function StoresDirectory({ initialStores }: StoresDirectoryProps) {
  const { region, isStorePinned, togglePinnedStore } = useApp();
  const [stores, setStores] = useState<StoreDTO[]>(initialStores);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<"all" | StoreCategorySlug>("all");

  useEffect(() => {
    let active = true;
    fetch(`/api/stores?region=${encodeURIComponent(region)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.stores) setStores(data.stores);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [region]);

  const filtered = stores
    .filter((s) => {
      if (selectedCategory !== "all" && s.category !== selectedCategory) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const ap = isStorePinned(a.domain) ? 1 : 0;
      const bp = isStorePinned(b.domain) ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return a.name.localeCompare(b.name);
    });

  return (
    <>
      <TopBar
        showSearch
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search 130+ brands or any domain (e.g. Samsung, Zara, Nike)..."
      />

      <main className="mx-auto max-w-3xl px-3.5 pt-3">
        {/* Scrollable Store Category Pills */}
        <div
          role="tablist"
          aria-label="Store categories"
          className="no-scrollbar -mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 pb-2.5"
        >
          {STORE_CATEGORIES.map((cat) => (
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
              {cat.label}
            </button>
          ))}
        </div>

        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
            Stores ({filtered.length})
          </h1>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            A–Z · Region: {region}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div>
            <ResolveBrandCard query={searchQuery} />
            <FallbackSearchCard
              query={searchQuery}
              onReset={() => {
                setSearchQuery("");
                setSelectedCategory("all");
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filtered.map((store) => {
              const pinned = isStorePinned(store.domain);
              return (
                <div
                  key={store.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700"
                >
                  <Link
                    href={`/stores/${encodeURIComponent(store.slug)}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200/70 bg-white p-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                      {store.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={store.logoUrl}
                          alt={store.name}
                          loading="lazy"
                          className="h-6 w-6 object-contain"
                        />
                      ) : (
                        <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {store.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {store.name}
                        </p>
                        <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {store.region}
                        </span>
                      </div>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {store.activeCouponCount
                          ? `${store.activeCouponCount} active codes · `
                          : ""}
                        {store.domain}
                      </p>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={pinned ? `Unpin ${store.name}` : `Pin ${store.name}`}
                      onClick={() => togglePinnedStore(store.domain)}
                      className={cn(
                        "inline-flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95",
                        pinned
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400"
                          : "border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                      )}
                    >
                      <Pin className="h-4 w-4" fill={pinned ? "currentColor" : "none"} />
                    </button>
                    <Link
                      href={`/stores/${encodeURIComponent(store.slug)}`}
                      aria-label={`View ${store.name} codes`}
                      className="inline-flex h-9 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
