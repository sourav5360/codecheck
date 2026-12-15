"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Barcode,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  LineChart,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { CouponDTO, FailureReason } from "@/lib/types";
import {
  cn,
  formatDiscountBadge,
  formatRelativeTime,
  formatSourceLabel,
  getEligibilityPills,
  getExpiryDisplay,
  getPriceHistoryLinks,
} from "@/lib/utils";
import { useApp } from "./AppProviders";
import { BarcodeModal } from "./BarcodeModal";

interface CouponCardProps {
  coupon: CouponDTO;
  hideStoreLink?: boolean;
  muted?: boolean;
  computedSavings?: number | null;
}

const FAILURE_REASONS: Array<{ value: FailureReason; label: string }> = [
  { value: "expired", label: "Expired" },
  { value: "min_spend", label: "Min. spend" },
  { value: "invalid", label: "Invalid" },
];

const MONOGRAM_COLORS = [
  "bg-emerald-600 text-white",
  "bg-indigo-600 text-white",
  "bg-sky-600 text-white",
  "bg-amber-600 text-white",
  "bg-rose-600 text-white",
  "bg-violet-600 text-white",
  "bg-teal-600 text-white",
];

function getMonogramColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length];
}

export function CouponCard({
  coupon,
  hideStoreLink = false,
  muted = false,
  computedSavings = null,
}: CouponCardProps) {
  const {
    isCouponSaved,
    toggleSavedCoupon,
    isCouponTried,
    registerCopy,
    submitVerification,
  } = useApp();

  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [lowvynCopied, setLowvynCopied] = useState(false);
  const [inlinePrompt, setInlinePrompt] = useState<"hidden" | "ask" | "reason" | "done">("hidden");
  const [voting, setVoting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [imgTier, setImgTier] = useState<"product" | "favicon" | "monogram">(() =>
    coupon.productImageUrl ? "product" : "favicon"
  );

  const saved = isCouponSaved(coupon.id);
  const tried = isCouponTried(coupon.id);
  const compactThumbBadge =
    typeof computedSavings === "number" && computedSavings > 0
      ? `-$${computedSavings % 1 === 0 ? computedSavings.toFixed(0) : computedSavings.toFixed(0)}`
      : coupon.discountType === "percent" && coupon.discountValue
        ? `${Math.round(coupon.discountValue)}%`
        : coupon.discountType === "fixed" && coupon.discountValue
          ? `$${Math.round(coupon.discountValue)}`
          : coupon.discountType === "free_ship"
            ? "FREE"
            : "BOGO";
  const badge = formatDiscountBadge(coupon.discountType, coupon.discountValue, computedSavings);
  const eligibility = getEligibilityPills(coupon);
  const expiry = getExpiryDisplay(coupon.endDate, coupon.isOngoing, nowMs);
  const lastVerifiedLabel = formatRelativeTime(coupon.lastVerifiedAt, nowMs);

  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(coupon.store.domain)}&sz=128`;
  const monogram = coupon.store.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    if (expiry.state !== "urgent") return;
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [expiry.state]);

  const handleImageError = () => {
    setImgTier((prev) => (prev === "product" ? "favicon" : "monogram"));
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(coupon.code);
      } else {
        const el = document.createElement("textarea");
        el.value = coupon.code;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
    } catch {
      // Clipboard fallback ignored
    }

    setCopied(true);
    registerCopy({
      id: coupon.id,
      code: coupon.code,
      storeName: coupon.store.name,
    });
    setInlinePrompt("ask");

    setTimeout(() => setCopied(false), 2600);
  };

  const handleVote = async (worked: boolean, reason: FailureReason | null = null) => {
    setVoting(true);
    await submitVerification(coupon.id, worked, reason);
    setVoting(false);
    setInlinePrompt("done");
    setTimeout(() => setInlinePrompt("hidden"), 1800);
  };

  const hasProductUrl = Boolean(coupon.productUrl);
  const secondaryUrl = coupon.productUrl || coupon.store.storeUrl;
  const secondaryLabel = hasProductUrl ? "View Product" : "Open Store";
  const isDealOnly = coupon.offerType === "deal";
  const isClipCoupon = coupon.offerType === "clip_coupon";
  const isNonCodeOffer = isDealOnly || isClipCoupon;
  const { camelUrl, supportsLowvyn } = getPriceHistoryLinks(coupon.productUrl);

  const handleLowvynCheck = async () => {
    if (coupon.productUrl && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(coupon.productUrl);
        setLowvynCopied(true);
        setTimeout(() => setLowvynCopied(false), 2000);
      } catch {
        // ignore
      }
    }
    window.open("https://lowvyn.com/check-deal", "_blank", "noopener,noreferrer");
  };

  return (
    <article
      className={cn(
        "rounded-2xl border bg-white p-3.5 transition-all dark:bg-zinc-900/90",
        muted || tried
          ? "border-zinc-200/70 opacity-75 dark:border-zinc-800/70"
          : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
      )}
    >
      {/* Top Section: 64x64 Thumbnail (with anchored Discount Pill) + Title & Eligibility */}
      <div className="flex items-start gap-3">
        {/* Data Point 1: 64x64 Rounded Thumbnail with 3-Tier Fallback & Anchored Discount Pill */}
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/80">
          {imgTier === "product" && coupon.productImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coupon.productImageUrl}
              alt={coupon.productName || coupon.store.name}
              loading="lazy"
              onError={handleImageError}
              className="h-full w-full object-cover"
            />
          ) : imgTier === "favicon" ? (
            <div className="flex h-full w-full items-center justify-center bg-white p-3 dark:bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={faviconUrl}
                alt={coupon.store.name}
                loading="lazy"
                onError={handleImageError}
                className="h-9 w-9 object-contain"
              />
            </div>
          ) : (
            <div
              className={cn(
                "flex h-full w-full items-center justify-center text-base font-extrabold tracking-tight",
                getMonogramColor(coupon.store.domain)
              )}
            >
              {monogram}
            </div>
          )}

          {/* Compact Discount Pill anchored to bottom-left (never truncates) */}
          <span
            className={cn(
              "absolute bottom-1 left-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-tight shadow-sm whitespace-nowrap",
              computedSavings && computedSavings > 0
                ? "bg-emerald-600 text-white"
                : coupon.discountType === "free_ship"
                  ? "bg-sky-600 text-white"
                  : "bg-zinc-950/90 text-white dark:bg-emerald-600 dark:text-white"
            )}
          >
            {compactThumbBadge}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          {/* Data Point 2: Store + Short Title (1 line max) */}
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              {hideStoreLink ? (
                <span>{coupon.store.name}</span>
              ) : (
                <Link
                  href={`/stores/${encodeURIComponent(coupon.store.slug)}`}
                  className="hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                >
                  {coupon.store.name}
                </Link>
              )}
              <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
              <span className="font-normal text-zinc-700 dark:text-zinc-300">
                {coupon.title}
              </span>
            </p>
            {tried && (
              <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                Tried
              </span>
            )}
          </div>

          {/* Data Point 3: Deal-Type Badge + Eligibility Pills + Sale/Original Price */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {coupon.offerType === "code" ? (
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                CODE: {coupon.code}
              </span>
            ) : coupon.offerType === "clip_coupon" ? (
              <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                CLIP COUPON
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                PRICE DROP
                {coupon.discountType === "percent" && coupon.discountValue
                  ? ` (-${Math.round(coupon.discountValue)}%)`
                  : ""}
              </span>
            )}

            {typeof coupon.salePrice === "number" && coupon.salePrice > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-zinc-950 dark:text-zinc-50">
                ${coupon.salePrice.toFixed(2)}
                {typeof coupon.originalPrice === "number" &&
                  coupon.originalPrice > coupon.salePrice && (
                    <span className="font-normal text-zinc-400 line-through">
                      ${coupon.originalPrice.toFixed(2)}
                    </span>
                  )}
              </span>
            )}

            {computedSavings && computedSavings > 0 && (
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {badge}
              </span>
            )}

            {eligibility.slice(0, 2).map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {pill}
              </span>
            ))}
          </div>

          {/* Data Point 4: Trust & 3-State Expiry Line */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
            <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
              <ShieldCheck
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  coupon.successRate >= 80
                    ? "text-emerald-600 dark:text-emerald-400"
                    : coupon.successRate >= 55
                      ? "text-amber-500"
                      : "text-zinc-400"
                )}
              />
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {coupon.successRate}% worked
              </span>
              <span className="text-zinc-400 dark:text-zinc-600">·</span>
              <span>{lastVerifiedLabel}</span>
            </div>

            <div
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                expiry.state === "urgent"
                  ? "text-amber-600 dark:text-amber-400"
                  : expiry.state === "expired"
                    ? "text-red-600 dark:text-red-400"
                    : "text-zinc-500 dark:text-zinc-400"
              )}
            >
              <Clock className="h-3 w-3 shrink-0" />
              <span>{expiry.label}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Data Point 5: Action Row */}
      <div className="mt-3 flex items-center gap-2">
        {isNonCodeOffer ? (
          <a
            href={secondaryUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex h-11 flex-1 items-center justify-between gap-2 rounded-xl px-3.5 text-sm font-semibold text-white transition",
              isClipCoupon
                ? "bg-violet-600 hover:bg-violet-700"
                : "bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
            )}
          >
            <span className="text-xs">
              {isClipCoupon ? "Clip coupon on page" : "Direct price drop"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold dark:bg-black/10">
              {secondaryLabel}
              <ExternalLink className="h-3.5 w-3.5" />
            </span>
          </a>
        ) : (
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white transition-all hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <span className="truncate font-mono text-[13px] tracking-wide">
              {coupon.code}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/15 px-2 py-1 text-xs font-semibold">
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied ✓
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Code
                </>
              )}
            </span>
          </button>
        )}

        {!isNonCodeOffer && secondaryUrl && (
          <a
            href={secondaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <span className="hidden xs:inline sm:inline">{secondaryLabel}</span>
            <span className="sm:hidden">{hasProductUrl ? "Product" : "Store"}</span>
            <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
          </a>
        )}

        {!isNonCodeOffer && (
          <button
            type="button"
            onClick={() => setBarcodeOpen(true)}
            aria-label={`Show in-store barcode for ${coupon.code}`}
            title="Show in-store barcode & QR"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Barcode className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => toggleSavedCoupon(coupon.id)}
          aria-label={saved ? "Remove bookmark" : "Save coupon"}
          className={cn(
            "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-95",
            saved
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400"
              : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800"
          )}
        >
          <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
        </button>
      </div>

      {/* Inline Feedback Bar */}
      {inlinePrompt !== "hidden" && (
        <div className="mt-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/70">
          {inlinePrompt === "done" ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Thanks for verifying!
            </p>
          ) : inlinePrompt === "ask" ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Did <span className="font-mono font-semibold">{coupon.code}</span> work?
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <ThumbsUp className="h-3 w-3" />
                  Yes
                </button>
                <button
                  type="button"
                  disabled={voting}
                  onClick={() => setInlinePrompt("reason")}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <ThumbsDown className="h-3 w-3" />
                  No
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                Reason (optional):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {FAILURE_REASONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    disabled={voting}
                    onClick={() => handleVote(false, r.value)}
                    className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    {r.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote(false, null)}
                  className="px-1.5 py-1 text-[11px] text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                >
                  Skip
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hidden Details: Product Name, Full Terms & Original Source Thread/Video Link */}
      <div className="mt-2 border-t border-zinc-100 pt-2 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          aria-expanded={showDetails}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
        >
          <span>Details</span>
          {showDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        {showDetails && (
          <div className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {coupon.productName && (
              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                Item: {coupon.productName}
              </p>
            )}
            {coupon.terms && <p>{coupon.terms}</p>}
            {coupon.maxDiscount && (
              <p className="text-[11px] text-zinc-500">
                Max discount cap: ${coupon.maxDiscount}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Source:</span>
              {coupon.sourceUrl ? (
                <a
                  href={coupon.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  {formatSourceLabel(coupon.sourceName)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="font-medium">{formatSourceLabel(coupon.sourceName)}</span>
              )}
            </div>

            {/* 1-Tap Price-History Checks (CamelCamelCamel & Lowvyn) */}
            {(camelUrl || supportsLowvyn) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {camelUrl && (
                  <a
                    href={camelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:text-emerald-400"
                  >
                    <LineChart className="h-3 w-3" />
                    Check Price History
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
                {supportsLowvyn && (
                  <button
                    type="button"
                    onClick={handleLowvynCheck}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:text-emerald-400"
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

      {!isDealOnly && (
        <BarcodeModal
          open={barcodeOpen}
          code={coupon.code}
          storeName={coupon.store.name}
          title={coupon.title}
          onClose={() => setBarcodeOpen(false)}
        />
      )}
    </article>
  );
}
