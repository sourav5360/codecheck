"use client";

import { useState } from "react";
import { Check, Clock, Scissors, Store } from "lucide-react";
import type { FlyerItemDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";

function formatFlyerExpiry(validTo: string | null): { label: string; urgent: boolean } {
  if (!validTo) return { label: "Weekly flyer", urgent: false };
  const end = new Date(validTo);
  if (Number.isNaN(end.getTime())) return { label: "Weekly flyer", urgent: false };

  const diffHours = (end.getTime() - Date.now()) / (1000 * 60 * 60);
  if (diffHours > 0 && diffHours <= 48) {
    const h = Math.max(1, Math.floor(diffHours));
    return { label: `Ends in ${h}h`, urgent: true };
  }

  const formatted = end.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return { label: `Ends ${formatted}`, urgent: false };
}

export function FlyerItemCard({
  item,
  onTrackPrice,
}: {
  item: FlyerItemDTO;
  onTrackPrice?: (item: FlyerItemDTO) => void;
}) {
  const { isFlyerClipped, toggleClipFlyer } = useApp();
  const [imgFailed, setImgFailed] = useState(false);
  const clipped = isFlyerClipped(item.id);
  const expiry = formatFlyerExpiry(item.validTo);
  const monogram = item.merchant
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <article className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700">
      {/* 64x64 Thumbnail */}
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        {item.imageUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-1"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-emerald-600 text-sm font-extrabold text-white">
            {monogram}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-950 dark:text-zinc-50">
            {item.name}
          </h3>

          {/* 1-Tap Price-Match Clip Button */}
          <button
            type="button"
            onClick={() => toggleClipFlyer(item)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition active:scale-95",
              clipped
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400"
                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            )}
          >
            {clipped ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Clipped
              </>
            ) : (
              <>
                <Scissors className="h-3.5 w-3.5" />
                Clip
              </>
            )}
          </button>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
            <Store className="h-3 w-3" />
            {item.merchant}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
              expiry.urgent
                ? "text-amber-600 dark:text-amber-400"
                : "text-zinc-500 dark:text-zinc-400"
            )}
          >
            <Clock className="h-3 w-3" />
            {expiry.label}
          </span>
        </div>

        {/* Price + Multi-buy / Sale story + Optional Track Price */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            {item.currentPrice !== null && (
              <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                ${item.currentPrice.toFixed(2)}
              </span>
            )}
            {item.originalPrice !== null && (
              <span className="text-xs text-zinc-400 line-through">
                ${item.originalPrice.toFixed(2)}
              </span>
            )}
            {(item.prePriceText || item.saleStory) && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                {[item.prePriceText, item.saleStory].filter(Boolean).join(" · ")}
              </span>
            )}
          </div>

          {onTrackPrice && item.currentPrice !== null && (
            <button
              type="button"
              onClick={() => onTrackPrice(item)}
              className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Track Price
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
