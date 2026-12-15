"use client";

import { ExternalLink, Search } from "lucide-react";
import { buildFallbackSearchUrls } from "@/lib/utils";

interface FallbackSearchCardProps {
  query: string;
  heading?: string;
  subtitle?: string;
  onReset?: () => void;
}

export function FallbackSearchCard({
  query,
  heading,
  subtitle,
  onReset,
}: FallbackSearchCardProps) {
  const target = query.trim() || "online store";
  const { redditUrl, rfdUrl, xUrl, tiktokUrl } = buildFallbackSearchUrls(target);

  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        <Search className="h-5 w-5" />
      </div>
      <h2 className="mt-3 text-sm font-bold text-zinc-950 dark:text-zinc-50">
        {heading ?? `No active codes found for "${target}"`}
      </h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {subtitle ??
          "Check recent community & social posts in 1 tap (0 API credits):"}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <a
          href={redditUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.99] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          Search Reddit (30d)
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <a
          href={rfdUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          Search RedFlagDeals (30d)
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          Search X (7d)
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <a
          href={tiktokUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          Search TikTok (30d)
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="mt-3 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
        >
          Reset filters
        </button>
      )}
    </div>
  );
}
