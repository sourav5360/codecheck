"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Radar } from "lucide-react";
import type { SocialSearchResponse } from "@/lib/providers/social";
import { useApp } from "./AppProviders";

interface SocialScanPanelProps {
  storeName: string;
}

export function SocialScanPanel({ storeName }: SocialScanPanelProps) {
  const { region } = useApp();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SocialSearchResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleScan = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ store: storeName, region });
      const res = await fetch(`/api/social/search?${params.toString()}`);
      if (res.ok) {
        setData((await res.json()) as SocialSearchResponse);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2200);
  };

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Social Media Code Scan (Past 7d)
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Checks Reddit, X &amp; TikTok via Google Search · Cached 12h
          </p>
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-950 px-3 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Radar className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Scanning…" : "Scan Social Media"}
        </button>
      </div>

      {data && (
        <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          {data.message && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{data.message}</p>
          )}

          {data.codes.map((item) => (
            <div
              key={item.code}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/40 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/20"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                    {item.label}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    via {item.platform}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {item.title}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy(item.code)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 font-mono text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {copiedCode === item.code ? (
                    <>
                      <Check className="h-3 w-3" />
                      Copied ✓
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      {item.code}
                    </>
                  )}
                </button>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open social post"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
