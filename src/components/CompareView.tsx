"use client";

import { FormEvent, useState } from "react";
import {
  BellPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  Info,
  LineChart,
  Newspaper,
  Scale,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import type {
  AmazonProductResult,
  FlyerItemDTO,
  FlyerResponse,
  ProductComparisonItem,
  ProductSearchResponse,
} from "@/lib/types";
import { cn, getPriceHistoryLinks } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { FlyerItemCard } from "./FlyerItemCard";
import { UnitPriceModal } from "./UnitPriceModal";

const QUICK_SEARCHES = [
  "chicken",
  "detergent",
  "air fryer",
  "Sony WH-1000XM5",
  "iPhone",
];

function CompareResultCard({
  item,
  onTrackPrice,
}: {
  item: ProductComparisonItem;
  onTrackPrice: (target: {
    productName: string;
    productUrl: string | null;
    currentPrice: number;
  }) => void;
}) {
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

        <button
          type="button"
          onClick={() =>
            onTrackPrice({
              productName: item.title,
              productUrl: item.productUrl,
              currentPrice: item.estimatedNetPrice,
            })
          }
          title="Track target price drop"
          aria-label="Track price drop"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
        >
          <BellPlus className="h-4 w-4" />
        </button>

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

function AmazonResultCard({
  item,
  onTrackPrice,
}: {
  item: AmazonProductResult;
  onTrackPrice: (target: {
    productName: string;
    productUrl: string | null;
    currentPrice: number;
  }) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700">
      <div className="flex items-start gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/80">
          {!imgFailed && item.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.thumbnailUrl}
              alt={item.title}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-amber-500 text-sm font-extrabold text-white">
              AMZ
            </div>
          )}
          {item.saveWithCoupon && (
            <span className="absolute bottom-1 left-1 rounded-md bg-violet-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white shadow-sm">
              COUPON
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-950 dark:text-zinc-50">
            {item.title}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {item.saveWithCoupon && (
              <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                {item.saveWithCoupon}
              </span>
            )}
            {item.badges.slice(0, 2).map((b) => (
              <span
                key={b}
                className={cn(
                  "inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold",
                  /deal|limited|save/i.test(b)
                    ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                )}
              >
                {b}
              </span>
            ))}
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {typeof item.price === "number" ? (
              <span className="text-base font-extrabold text-zinc-950 dark:text-zinc-50">
                ${item.price.toFixed(2)}
              </span>
            ) : (
              <span className="text-xs font-semibold text-zinc-500">See price on Amazon</span>
            )}
            {typeof item.originalPrice === "number" &&
              typeof item.price === "number" &&
              item.originalPrice > item.price && (
                <span className="text-xs text-zinc-400 line-through">
                  ${item.originalPrice.toFixed(2)}
                </span>
              )}
            <span className="text-[11px] font-medium text-zinc-400">{item.currency}</span>
            {item.rating && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                · ★ {item.rating.toFixed(1)}
                {item.reviewsCount ? ` (${item.reviewsCount.toLocaleString()})` : ""}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <a
          href={item.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700"
        >
          {item.saveWithCoupon ? "Open & Clip on Amazon.ca" : "View on Amazon.ca"}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <a
          href={item.camelUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Check Amazon.ca price history on CamelCamelCamel"
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        >
          <LineChart className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">History</span>
        </a>

        {typeof item.price === "number" && (
          <button
            type="button"
            onClick={() =>
              onTrackPrice({
                productName: item.title,
                productUrl: item.productUrl,
                currentPrice: item.price as number,
              })
            }
            title="Track target price drop"
            aria-label="Track price drop"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
          >
            <BellPlus className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  );
}

export function CompareView() {
  const { region, postalCode } = useApp();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"flyers" | "amazon" | "online">("flyers");
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [amazonDealsOnly, setAmazonDealsOnly] = useState(false);

  const [loadingFlyers, setLoadingFlyers] = useState(false);
  const [flyerData, setFlyerData] = useState<FlyerResponse | null>(null);

  const [loadingAmazon, setLoadingAmazon] = useState(false);
  const [amazonData, setAmazonData] = useState<ProductSearchResponse | null>(null);

  const [loadingOnline, setLoadingOnline] = useState(false);
  const [onlineData, setOnlineData] = useState<ProductSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unitCalcOpen, setUnitCalcOpen] = useState(false);
  const [trackTarget, setTrackTarget] = useState<{
    productName: string;
    productUrl: string | null;
    currentPrice: number;
  } | null>(null);
  const [targetPriceInput, setTargetPriceInput] = useState("");
  const [trackSuccess, setTrackSuccess] = useState<string | null>(null);

  const handleSavePriceWatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!trackTarget) return;
    const price = Number.parseFloat(targetPriceInput);
    if (Number.isNaN(price) || price <= 0) return;

    const res = await fetch("/api/price-watches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productName: trackTarget.productName,
        query: query.trim() || trackTarget.productName.slice(0, 50),
        productUrl: trackTarget.productUrl,
        targetPrice: price,
        lastSeenPrice: trackTarget.currentPrice,
        region,
      }),
    });

    if (res.ok) {
      setTrackSuccess(`Tracking "${trackTarget.productName.slice(0, 32)}" below $${price.toFixed(2)}`);
      setTrackTarget(null);
      setTargetPriceInput("");
      setTimeout(() => setTrackSuccess(null), 3500);
    }
  };

  const runFlyerSearch = async (searchText: string) => {
    const clean = searchText.trim();
    if (clean.length < 2) return;
    setLoadingFlyers(true);
    setError(null);
    try {
      const params = new URLSearchParams({ q: clean, postalCode });
      const res = await fetch(`/api/flyers/search?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Local flyer search failed");
        return;
      }
      setFlyerData(json as FlyerResponse);
    } catch {
      setError("Network error while searching local flyers.");
    } finally {
      setLoadingFlyers(false);
    }
  };

  const runOnlineSearch = async (searchText: string, saleFlag: boolean) => {
    const clean = searchText.trim();
    if (clean.length < 2) return;
    setLoadingOnline(true);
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
        setError(json.error ?? "Online search failed");
        return;
      }
      setOnlineData(json as ProductSearchResponse);
    } catch {
      setError("Network error while searching online prices.");
    } finally {
      setLoadingOnline(false);
    }
  };

  const runAmazonSearch = async (searchText: string) => {
    const clean = searchText.trim();
    if (clean.length < 2) return;
    setLoadingAmazon(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: clean,
        region: "CA",
        engine: "amazon",
      });
      const res = await fetch(`/api/products/search?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Amazon.ca search failed");
        return;
      }
      setAmazonData(json as ProductSearchResponse);
    } catch {
      setError("Network error while searching Amazon.ca.");
    } finally {
      setLoadingAmazon(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "flyers") {
      // Runs Local Flyers by default so SerpApi/Serper credits are never spent unnecessarily
      setOnlineData(null);
      setAmazonData(null);
      runFlyerSearch(query);
    } else if (mode === "amazon") {
      runAmazonSearch(query);
    } else {
      runOnlineSearch(query, onSaleOnly);
    }
  };

  const handleSwitchMode = (nextMode: "flyers" | "amazon" | "online") => {
    setMode(nextMode);
    if (query.trim().length < 2) return;
    if (nextMode === "flyers" && !flyerData) {
      runFlyerSearch(query);
    } else if (nextMode === "amazon" && !amazonData) {
      runAmazonSearch(query);
    } else if (nextMode === "online" && !onlineData) {
      runOnlineSearch(query, onSaleOnly);
    }
  };

  const handleToggleSale = () => {
    const next = !onSaleOnly;
    setOnSaleOnly(next);
    if (mode === "online" && query.trim().length >= 2) {
      runOnlineSearch(query, next);
    }
  };

  const isLoading =
    mode === "flyers" ? loadingFlyers : mode === "amazon" ? loadingAmazon : loadingOnline;

  const displayedAmazonResults = (amazonData?.amazonResults ?? []).filter((item) =>
    amazonDealsOnly ? item.hasDeal : true
  );

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl px-3.5 pt-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-2 text-base font-bold text-zinc-950 dark:text-zinc-50">
              <Scale className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Unified Price Compare
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Searches free local weekly flyers ({postalCode}) first; check online stores + promo codes on demand.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUnitCalcOpen(true)}
            title="Unit-Price Calculator"
            aria-label="Open Unit-Price Calculator"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Scale className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden sm:inline">Unit Price</span>
          </button>
        </div>

        {trackSuccess && (
          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
            {trackSuccess}
          </div>
        )}

        {trackTarget && (
          <form
            onSubmit={handleSavePriceWatch}
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-3 dark:border-emerald-800 dark:bg-emerald-950/40"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Track: {trackTarget.productName}
              </p>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                Current: ${trackTarget.currentPrice.toFixed(2)} · Notify when at or below:
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                step="any"
                required
                autoFocus
                value={targetPriceInput}
                onChange={(e) => setTargetPriceInput(e.target.value)}
                placeholder={(trackTarget.currentPrice * 0.85).toFixed(2)}
                className="h-8 w-24 rounded-lg border border-zinc-300 bg-white px-2 text-xs font-semibold text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <button
                type="submit"
                className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Watch
              </button>
              <button
                type="button"
                onClick={() => setTrackTarget(null)}
                className="px-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Search Form */}
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any item (e.g. chicken, detergent, air fryer, iPhone)..."
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || query.trim().length < 2}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {isLoading ? "Searching…" : "Search"}
            </button>
          </div>

          {/* Segmented Mode Pills: Local Flyers (Free) | Amazon.ca + Coupons | Compare All Stores */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Compare mode"
              className="inline-flex flex-wrap rounded-xl bg-zinc-100 p-0.5 dark:bg-zinc-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "flyers"}
                onClick={() => handleSwitchMode("flyers")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                  mode === "flyers"
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                )}
              >
                <Newspaper className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Local Flyers
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "amazon"}
                onClick={() => handleSwitchMode("amazon")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                  mode === "amazon"
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                )}
              >
                <Tag className="h-3.5 w-3.5 text-amber-500" />
                Amazon.ca + Coupons
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "online"}
                onClick={() => handleSwitchMode("online")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                  mode === "online"
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                )}
              >
                <Scale className="h-3.5 w-3.5" />
                Compare All Stores
              </button>
            </div>

            {mode === "amazon" ? (
              <button
                type="button"
                aria-pressed={amazonDealsOnly}
                onClick={() => setAmazonDealsOnly((v) => !v)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                  amazonDealsOnly
                    ? "border-violet-500/50 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-950/50 dark:text-violet-300"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                )}
              >
                <Tag className="h-3.5 w-3.5" />
                Has Coupon / Deal Only
              </button>
            ) : mode === "online" ? (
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
            ) : (
              flyerData && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {flyerData.cached ? "Cached 6h · " : ""}Free Unlimited · {flyerData.postalCode}
                </span>
              )
            )}
          </div>
        </form>

        {/* Quick Search Chips */}
        {!flyerData && !amazonData && !onlineData && !isLoading && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Try searching local flyers:
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    if (mode === "flyers") runFlyerSearch(term);
                    else if (mode === "amazon") runAmazonSearch(term);
                    else runOnlineSearch(term, onSaleOnly);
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

        {/* LOCAL FLYERS RESULTS */}
        {mode === "flyers" && flyerData && (
          <section className="mt-4 space-y-3" aria-label="Local weekly flyer matches">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {flyerData.items.length} local flyer deal{flyerData.items.length === 1 ? "" : "s"} near {flyerData.postalCode}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSwitchMode("amazon")}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Search Amazon.ca + Coupons
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode("online")}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Compare All Stores
                </button>
              </div>
            </div>

            {flyerData.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/60">
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  No local weekly flyer matches for &quot;{query}&quot; near {flyerData.postalCode}.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("amazon")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-xs font-semibold text-white hover:bg-amber-600"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Search Amazon.ca + Coupons
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("online")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Compare All Stores
                  </button>
                </div>
              </div>
            ) : (
              flyerData.items.map((item) => (
                <FlyerItemCard
                  key={item.id}
                  item={item}
                  onTrackPrice={(fi: FlyerItemDTO) => {
                    if (fi.currentPrice === null) return;
                    setTrackTarget({
                      productName: fi.name,
                      productUrl: null,
                      currentPrice: fi.currentPrice,
                    });
                    setTargetPriceInput((fi.currentPrice * 0.85).toFixed(2));
                  }}
                />
              ))
            )}
          </section>
        )}

        {/* AMAZON.CA + CLIPPABLE COUPONS RESULTS */}
        {mode === "amazon" && amazonData && (
          <section className="mt-4 space-y-3" aria-label="Amazon.ca results with clippable coupons">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {displayedAmazonResults.length} Amazon.ca result
                {displayedAmazonResults.length === 1 ? "" : "s"}
                {amazonDealsOnly ? " with coupons or deals" : ""}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.amazon.ca/coupons"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-amber-700 hover:underline dark:text-amber-400"
                >
                  All Amazon.ca Coupons →
                </a>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {amazonData.cached ? (
                    <>
                      <Database className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      Cached 6h · 0 credits
                    </>
                  ) : amazonData.provider === "demo" ? (
                    <>
                      <Sparkles className="h-3 w-3 text-amber-500" />
                      Demo mode
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      Live Amazon.ca (SerpApi)
                    </>
                  )}
                </span>
              </div>
            </div>

            {displayedAmazonResults.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
                No Amazon.ca items matched your filter. Try turning off &quot;Has Coupon / Deal Only&quot;.
              </div>
            ) : (
              displayedAmazonResults.map((item) => (
                <AmazonResultCard
                  key={item.asin}
                  item={item}
                  onTrackPrice={(target) => {
                    setTrackTarget(target);
                    setTargetPriceInput((target.currentPrice * 0.85).toFixed(2));
                  }}
                />
              ))
            )}
          </section>
        )}

        {/* ONLINE + CODES RESULTS */}
        {mode === "online" && onlineData && (
          <section className="mt-4 space-y-3" aria-label="Online price comparison results">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {onlineData.results.length} online offers sorted by lowest estimated net price
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {onlineData.cached ? (
                  <>
                    <Database className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Cached 6h · 0 credits
                  </>
                ) : onlineData.provider === "demo" ? (
                  <>
                    <Sparkles className="h-3 w-3 text-amber-500" />
                    Demo mode
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Live via {onlineData.provider === "serpapi" ? "SerpApi" : "Serper"}
                  </>
                )}
              </span>
            </div>

            {onlineData.results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
                No matching online listings found. Try disabling &quot;On Sale Only&quot;.
              </div>
            ) : (
              onlineData.results.map((item) => (
                <CompareResultCard
                  key={item.id}
                  item={item}
                  onTrackPrice={(target) => {
                    setTrackTarget(target);
                    setTargetPriceInput((target.currentPrice * 0.85).toFixed(2));
                  }}
                />
              ))
            )}
          </section>
        )}
      </main>

      <UnitPriceModal open={unitCalcOpen} onClose={() => setUnitCalcOpen(false)} />
    </>
  );
}
