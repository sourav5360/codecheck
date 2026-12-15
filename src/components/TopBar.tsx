"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, Check, ChevronDown, MapPin, Moon, RefreshCw, ScanBarcode, Search, Sun, X } from "lucide-react";
import { useApp } from "./AppProviders";
import type { Region } from "@/lib/types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import { MyPerksModal } from "./MyPerksModal";

const REGIONS: Region[] = ["CA", "US", "Global"];

const DESKTOP_LINKS = [
  { href: "/", label: "Browse" },
  { href: "/compare", label: "Compare" },
  { href: "/stores", label: "Stores" },
  { href: "/saved", label: "Saved" },
  { href: "/submit", label: "Submit" },
];

interface TopBarProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  showSearch?: boolean;
}

export function TopBar({
  searchQuery = "",
  onSearchChange,
  searchPlaceholder = "Search store, domain, or code...",
  showSearch = false,
}: TopBarProps) {
  const pathname = usePathname();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [perksOpen, setPerksOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [postalOpen, setPostalOpen] = useState(false);
  const [postalDraft, setPostalDraft] = useState("");
  const [postalError, setPostalError] = useState(false);
  const {
    region,
    setRegion,
    postalCode,
    setPostalCode,
    theme,
    toggleTheme,
    lastSyncAt,
    lastSyncSummary,
    refreshingFeeds,
    refreshMessage,
    triggerManualRefresh,
  } = useApp();

  const updatedLabel = lastSyncAt ? `Updated ${formatRelativeTime(lastSyncAt)}` : "Refresh";

  const formatSourceShort = (name: string) => {
    switch (name) {
      case "rfd":
        return "RFD";
      case "amazon_drops":
        return "Amazon";
      case "slickdeals":
        return "Slickdeals";
      case "smartcanucks":
        return "SmartCanucks";
      case "dealnews":
        return "DealNews";
      case "youtube":
        return "YouTube";
      default:
        return name;
    }
  };

  const handleSavePostal = (e: FormEvent) => {
    e.preventDefault();
    const clean = postalDraft.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(clean) || /^\d{5}$/.test(clean)) {
      setPostalCode(clean);
      setPostalError(false);
      setPostalOpen(false);
    } else {
      setPostalError(true);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/95 pt-safe">
      <div className="mx-auto max-w-3xl px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 focus:outline-none">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                <Check className="h-4 w-4" strokeWidth={3} />
              </span>
              <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                CodeCheck
              </span>
            </Link>

            <nav aria-label="Desktop navigation" className="hidden items-center gap-1 md:flex">
              {DESKTOP_LINKS.map((link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Compact My Perks Eligibility Button */}
            <button
              type="button"
              onClick={() => setPerksOpen(true)}
              aria-label="My Perks eligibility profile"
              title="My Perks (Student, Email, EPP, Birthday)"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-semibold text-zinc-700 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-700"
            >
              <Award className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">My Perks</span>
            </button>

            {/* Compact Manual Refresh & Sync Diagnostics Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSyncMenuOpen((v) => !v)}
                title={updatedLabel}
                aria-label="Refresh coupon feeds and view sync diagnostics"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", refreshingFeeds && "animate-spin text-emerald-600")}
                />
                <span className="hidden sm:inline">
                  {refreshingFeeds ? "Syncing…" : updatedLabel}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>

              {syncMenuOpen && (
                <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl border border-zinc-200 bg-white p-3 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      Feed Sync Diagnostics
                    </span>
                    <button
                      type="button"
                      onClick={() => setSyncMenuOpen(false)}
                      aria-label="Close sync diagnostics"
                      className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {lastSyncSummary ? (
                    <div className="mt-2 space-y-1.5 rounded-xl bg-zinc-50 p-2.5 text-[11px] dark:bg-zinc-950/70">
                      <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                        Last sync: {lastSyncSummary.codesAdded} added ({lastSyncSummary.itemsFetched} fetched)
                      </p>
                      <p className="leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {lastSyncSummary.sources
                          .map((s) =>
                            s.error
                              ? `${formatSourceShort(s.name)}: err`
                              : `${formatSourceShort(s.name)}: ${s.fetched}`
                          )
                          .join(" · ")}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 rounded-xl bg-zinc-50 p-2.5 text-[11px] text-zinc-500 dark:bg-zinc-950/70 dark:text-zinc-400">
                      {updatedLabel}. Tap Refresh Now to pull live deals from RFD, Amazon Drops, Slickdeals, SmartCanucks &amp; DealNews.
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={refreshingFeeds}
                    onClick={() => {
                      triggerManualRefresh();
                    }}
                    className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", refreshingFeeds && "animate-spin")} />
                    {refreshingFeeds ? "Syncing 6 free feeds…" : "Refresh Feeds Now"}
                  </button>
                </div>
              )}
            </div>

            {/* Compact Postal / ZIP Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setPostalDraft(postalCode);
                  setPostalError(false);
                  setPostalOpen((v) => !v);
                }}
                aria-label="Set postal or ZIP code"
                title="Local flyers postal / ZIP code"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <MapPin className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span className="font-mono">{postalCode}</span>
              </button>

              {postalOpen && (
                <form
                  onSubmit={handleSavePostal}
                  className="absolute right-0 top-10 z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-3 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    Postal / ZIP Code
                  </label>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      type="text"
                      value={postalDraft}
                      onChange={(e) => {
                        setPostalDraft(e.target.value.toUpperCase());
                        setPostalError(false);
                      }}
                      placeholder="M5V 3A8 or 10001"
                      className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 font-mono text-xs uppercase text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Set
                    </button>
                  </div>
                  {postalError && (
                    <p className="mt-1 text-[10px] text-red-600 dark:text-red-400">
                      Enter Canadian (A1A1A1) or US 5-digit ZIP.
                    </p>
                  )}
                </form>
              )}
            </div>

            {/* Region Toggle */}
            <div
              role="group"
              aria-label="Region filter"
              className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900"
            >
              {REGIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-semibold transition-all",
                    region === r
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Refresh status toast */}
        {refreshMessage && (
          <p className="mt-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            {refreshMessage}
          </p>
        )}

        {/* Sticky Search Bar with Compact Barcode Scanner Icon */}
        {showSearch && onSearchChange && (
          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search coupons"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-16 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-emerald-500 dark:focus:bg-zinc-950"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => onSearchChange("")}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Scan product barcode"
                title="Scan barcode"
                onClick={() => setScannerOpen(true)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-emerald-400"
              >
                <ScanBarcode className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {onSearchChange && (
        <BarcodeScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onDetected={(val) => onSearchChange(val)}
        />
      )}

      <MyPerksModal open={perksOpen} onClose={() => setPerksOpen(false)} />
    </header>
  );
}
