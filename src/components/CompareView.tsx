"use client";

import { FormEvent, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  Info,
  LineChart,
  Scale,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import type { ProductComparisonItem, ProductSearchResponse } from "@/lib/types";
import { cn, getPriceHistoryLinks } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";

const QUICK_SEARCHES = [
  "Sony WH-1000XM5",
  "Anker 65W GaN Charger",
  "Ninja Air Fryer",
  "Nike Pegasus 41",
];

function CompareResultCard({ item }: { item: ProductComparisonItem }) {
  const { registerCopy } = useApp();
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [lowvynCopied, setLowvynCopied] = useState(false);
  const [imgTier, setImgTier] = useState<"product" | "favicon" | "monogram">(() =>
    item.thumbnailUrl ? "product" : "favicon"
  );

  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.merchantDomain)}&sz=128`;
  const monogram = item.merchantName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const { camelUrl, supportsLowvyn } = getPriceHistoryLinks(item.productUrl);

  const handleCopyCode = async () => {
    if (!item.bestCoupon) return;
    try {
      await navigator.clipboard?.writeText(item.bestCoupon.code);
    } catch {
      // ignore
    }
    setCopied(true);
    registerCopy({
      id: item.bestCoupon.id,
      code: item.bestCoupon.code,
      storeName: item.merchantName,
    });
    setTimeout(() => setCopied(false), 2400);
  };

  const handleLowvyn = async () => {
    if (item.productUrl && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(item.productUrl);
        setLowvynCopied(true);
        setTimeout(() => setLowvynCopied(false), 2000);
      } catch {
        // ignore
      }
    }
    window.open("https://lowvyn.com/check-deal", "_blank", "noopener,noreferrer");
  };

  const hasDiscount = Boolean(item.bestCoupon && item.bestCoupon.savings > 0);

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700">
      <div className="flex items-start gap-3">
        {/* 64x64 Product Thumbnail with 3-tier fallback */}
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/80">
          {imgTier === "product" && item.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.thumbnailUrl}
              alt={item.title}
              loading="lazy"
              onError={() => setImgTier("favicon")}
              className="h-full w-full object-cover"
            />
          ) : imgTier === "favicon" ? (
            <div className="flex h-full w-full items-center justify-center bg-white p-3 dark:bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={faviconUrl}
                alt={item.merchantName}
                loading="lazy"
                onError={() => setImgTier("monogram")}
                className="h-9 w-9 object-contain"
              />
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-emerald-600 text-base font-extrabold text-white">
              {monogram}
            </div>
          )}

          {item.bestCoupon && (
            <span className="absolute bottom-1 left-1 max-w-[calc(100%-8px)] truncate rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white shadow-sm">
              {item.bestCoupon.discountLabel}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {/* Product Title (2 lines max) */}
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-950 dark:text-zinc-50">
            {item.title}
          </h3>

          <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {item.merchantName}
            {item.onSale && (
              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                On Sale
              </span>
            )}
          </p>

          {/* Price Row + Est. after code */}
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {hasDiscount ? (
              <>
                <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  ${item.estimatedNetPrice.toFixed(2)}
                </span>
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Est. after code
                </span>
                <span className="text-xs text-zinc-400 line-through">
                  ${item.price.toFixed(2)}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-extrabold text-zinc-950 dark:text-zinc-50">
                  ${item.price.toFixed(2)}
                </span>
                {item.originalPrice && (
                  <span className="text-xs text-zinc-400 line-through">
                    ${item.originalPrice.toFixed(2)}
                  </span>
                )}
              </>
            )}
            <span className="text-[11px] font-medium text-zinc-400">{item.currency}</span>
          </div>

          {hasDiscount && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <Info className="h-3 w-3 shrink-0" />
              <span>Brand/electronics exclusions may apply</span>
            </p>
          )}
        </div>
      </div>

      {/* Action Row */}
      <div className="mt-3 flex items-center gap-2">
        {item.bestCoupon ? (
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99]"
          >
            <span className="truncate font-mono text-[12px] tracking-wide">
              {item.bestCoupon.code}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/15 px-2 py-1 text-[11px] font-semibold">
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  Copied ✓
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy Code
                </>
              )}
            </span>
          </button>
        ) : (
          <span className="flex h-10 flex-1 items-center rounded-xl border border-dashed border-zinc-200 px-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            No store code matched
          </span>
        )}

        <a
          href={item.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-950 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          Buy at Store
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Collapsible Details: Coupon Terms + 1-Tap Price-History Check */}
      {(item.bestCoupon?.terms || camelUrl || supportsLowvyn) && (
        <div className="mt-2.5 border-t border-zinc-100 pt-2 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <span>Details &amp; Price History</span>
            {showDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>

          {showDetails && (
            <div className="mt-2 space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
              {item.bestCoupon?.terms && (
                <p>
                  <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                    Code Terms ({item.bestCoupon.code}):
                  </strong>{" "}
                  {item.bestCoupon.terms}
                </p>
              )}

              {(camelUrl || supportsLowvyn) && (
                <div className="flex flex-wrap items-center gap-2">
                  {camelUrl && (
                    <a
                      href={camelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    >
                      <LineChart className="h-3 w-3" />
                      Check Price History
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                  {supportsLowvyn && (
                    <button
                      type="button"
                      onClick={handleLowvyn}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    >
                      <LineChart className="h-3 w-3" />
                      {lowvynCopied ? "Link Copied · Opening Lowvyn" : "Check Deal on Lowvyn"}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function CompareView() {
  const { region } = useApp();
  const [query, setQuery] = useState("");
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ProductSearchResponse | null>(null);

  const runSearch = async (searchText: string, saleFlag: boolean) => {
    const clean = searchText.trim();
    if (clean.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: clean,
        region,
        onSale: String(saleFlag),
      });
      const res = await fetch(`/api/products/search?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Search failed");
        return;
      }
      setData(json as ProductSearchResponse);
    } catch {
      setError("Network error while searching prices.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(query, onSaleOnly);
  };

  const handleToggleSale = () => {
    const next = !onSaleOnly;
    setOnSaleOnly(next);
    if (query.trim().length >= 2) {
      runSearch(query, next);
    }
  };

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl px-3.5 pt-4">
        <div className="mb-3">
          <h1 className="flex items-center gap-2 text-base font-bold text-zinc-950 dark:text-zinc-50">
            <Scale className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Compare Live Product Prices + Codes
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Finds live store prices ({region}) and automatically applies our best verified coupon code.
          </p>
        </div>

        {/* Search Form + On Sale Only Toggle */}
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any product (e.g. Sony WH-1000XM5, iPhone 16)..."
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
              />
            </div>
            <button
              type="submit"
              disabled={loading || query.trim().length < 2}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? "Searching…" : "Compare"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-pressed={onSaleOnly}
              onClick={handleToggleSale}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                onSaleOnly
                  ? "border-amber-500/50 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              )}
            >
              <Tag className="h-3.5 w-3.5" />
              On Sale Only
            </button>

            {data && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {data.cached ? (
                  <>
                    <Database className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Cached 6h · 0 API credits
                  </>
                ) : data.provider === "demo" ? (
                  <>
                    <Sparkles className="h-3 w-3 text-amber-500" />
                    Demo results (add SERPAPI_KEY for live Google Shopping)
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Live via {data.provider === "serpapi" ? "SerpApi" : "Serper"} · Cached 6h
                  </>
                )}
              </span>
            )}
          </div>
        </form>

        {/* Quick Search Chips */}
        {!data && !loading && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Try comparing:
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    runSearch(term, onSaleOnly);
                  }}
                  className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:text-emerald-400"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Comparison Results */}
        {data && (
          <section className="mt-4 space-y-3" aria-label="Price comparison results">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {data.results.length} offers sorted by lowest estimated net price
              </span>
            </div>

            {data.results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
                No matching listings found. Try disabling &quot;On Sale Only&quot; or broadening your query.
              </div>
            ) : (
              data.results.map((item) => (
                <CompareResultCard key={item.id} item={item} />
              ))
            )}
          </section>
        )}
      </main>
    </>
  );
}
