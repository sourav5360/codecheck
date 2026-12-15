"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { useApp } from "./AppProviders";

interface ResolveBrandCardProps {
  query: string;
}

export function ResolveBrandCard({ query }: ResolveBrandCardProps) {
  const router = useRouter();
  const { region, postalCode } = useApp();
  const [resolving, setResolving] = useState(false);

  const clean = query.trim();
  if (clean.length < 2) return null;

  const handleResolve = async () => {
    setResolving(true);
    try {
      const res = await fetch("/api/stores/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean, region, postalCode }),
      });
      if (res.ok) {
        const data = (await res.json()) as { slug: string };
        router.push(`/stores/${encodeURIComponent(data.slug)}`);
      }
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/40">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-zinc-50">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Check codes for &quot;{clean}&quot;
        </p>
        <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
          Auto-checks DiscountDB, Flipp local flyers &amp; opens the store page with Social Scan.
        </p>
      </div>

      <button
        type="button"
        disabled={resolving}
        onClick={handleResolve}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
      >
        {resolving ? "Checking…" : `Check codes for "${clean}"`}
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
