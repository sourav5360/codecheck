"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  Bookmark,
  Check,
  ChevronRight,
  CreditCard,
  Pin,
  Plus,
  Radar,
  Scissors,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import type {
  CouponDTO,
  LoyaltyBarcodeFormat,
  LoyaltyCardItem,
  PriceWatchDTO,
  StoreDTO,
  WatchlistDTO,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";
import { BarcodeModal } from "./BarcodeModal";

interface SavedViewProps {
  allCoupons: CouponDTO[];
  allStores: StoreDTO[];
  initialWatchlists: WatchlistDTO[];
  initialPriceWatches: PriceWatchDTO[];
}

const CARD_COLORS = [
  { label: "Emerald", value: "#059669" },
  { label: "Slate", value: "#18181b" },
  { label: "Blue", value: "#2563eb" },
  { label: "Red", value: "#dc2626" },
  { label: "Amber", value: "#d97706" },
  { label: "Violet", value: "#7c3aed" },
];

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SavedView({
  allCoupons,
  allStores,
  initialWatchlists,
  initialPriceWatches,
}: SavedViewProps) {
  const {
    region,
    savedCouponIds,
    pinnedStoreDomains,
    togglePinnedStore,
    clippedFlyers,
    toggleClipFlyer,
    toggleClipUsed,
    clearExpiredClips,
    loyaltyCards,
    saveLoyaltyCard,
    deleteLoyaltyCard,
    savedThisMonth,
    savedAllTime,
    recordSavings,
    subscribeCouponUpdate,
  } = useApp();

  const [subTab, setSubTab] = useState<"saved" | "price-match" | "cards">("saved");
  const [coupons, setCoupons] = useState(allCoupons);
  const [watchlists, setWatchlists] = useState<WatchlistDTO[]>(initialWatchlists);
  const [priceWatches, setPriceWatches] = useState<PriceWatchDTO[]>(initialPriceWatches);
  const [keywordInput, setKeywordInput] = useState("");
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [alertStatus, setAlertStatus] = useState<string | null>(null);

  // Loyalty Wallet form + modal state
  const [showCardForm, setShowCardForm] = useState(false);
  const [cardLabel, setCardLabel] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardFormat, setCardFormat] = useState<LoyaltyBarcodeFormat>("CODE128");
  const [cardColor, setCardColor] = useState(CARD_COLORS[0].value);
  const [activeCard, setActiveCard] = useState<LoyaltyCardItem | null>(null);

  // Quick savings log when checking off a price-match clip
  const [savingsPromptItem, setSavingsPromptItem] = useState<string | null>(null);
  const [savingsAmountDraft, setSavingsAmountDraft] = useState("");

  useEffect(() => {
    try {
      setAlertsEnabled(localStorage.getItem("codecheck:expiry_alerts") === "true");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return subscribeCouponUpdate((updated, demoted) => {
      setCoupons((prev) =>
        demoted
          ? prev.filter((c) => c.id !== updated.id)
          : prev.map((c) => (c.id === updated.id ? updated : c))
      );
    });
  }, [subscribeCouponUpdate]);

  const pinnedStores = allStores.filter((s) =>
    pinnedStoreDomains.includes(s.domain.toLowerCase())
  );
  const bookmarkedCoupons = coupons.filter((c) => savedCouponIds.includes(c.id));

  const handleToggleAlerts = async () => {
    setAlertStatus(null);
    if (alertsEnabled) {
      setAlertsEnabled(false);
      try {
        localStorage.setItem("codecheck:expiry_alerts", "false");
      } catch {
        // ignore
      }
      setAlertStatus("Expiry & watchlist alerts turned off.");
      return;
    }

    if (typeof window === "undefined" || !("Notification" in window)) {
      setAlertStatus("Web Push notifications are not supported in this browser.");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setAlertStatus("Notification permission was denied.");
      return;
    }

    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    const expiringSaved = bookmarkedCoupons.filter((c) => c.endDate && !c.isOngoing);

    if (vapidPublicKey && "serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const keyBytes = urlBase64ToUint8Array(vapidPublicKey);
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer as ArrayBuffer,
        });
        const json = sub.toJSON();
        if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
              isWatchlistSubscriber: true,
            }),
          });
          for (const c of expiringSaved) {
            await fetch("/api/push/subscribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                endpoint: json.endpoint,
                keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
                couponId: c.id,
                endDate: c.endDate,
                isWatchlistSubscriber: true,
              }),
            });
          }
        }
      } catch {
        // Keep local toggle active
      }
    }

    setAlertsEnabled(true);
    try {
      localStorage.setItem("codecheck:expiry_alerts", "true");
    } catch {
      // ignore
    }
    setAlertStatus("Alerts enabled for 24h expiry reminders, watchlists & price drops.");
  };

  const handleAddKeyword = async (e: FormEvent) => {
    e.preventDefault();
    const clean = keywordInput.trim();
    if (clean.length < 2) return;
    setAddingKeyword(true);
    try {
      const res = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: clean, region }),
      });
      if (res.ok) {
        const data = (await res.json()) as { watchlist: WatchlistDTO };
        setWatchlists((prev) =>
          prev.some((w) => w.id === data.watchlist.id)
            ? prev
            : [data.watchlist, ...prev]
        );
        setKeywordInput("");
      }
    } finally {
      setAddingKeyword(false);
    }
  };

  const handleRemoveKeyword = async (id: string) => {
    setWatchlists((prev) => prev.filter((w) => w.id !== id));
    await fetch(`/api/watchlists?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  };

  const handleRemovePriceWatch = async (id: string) => {
    setPriceWatches((prev) => prev.filter((w) => w.id !== id));
    await fetch(`/api/price-watches?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  };

  const handleSaveLoyaltyCard = (e: FormEvent) => {
    e.preventDefault();
    if (!cardLabel.trim() || !cardNumber.trim()) return;
    saveLoyaltyCard({
      label: cardLabel,
      cardNumber,
      barcodeFormat: cardFormat,
      accentColor: cardColor,
    });
    setCardLabel("");
    setCardNumber("");
    setCardFormat("CODE128");
    setShowCardForm(false);
  };

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl space-y-5 px-3.5 pt-4">
        {/* Header + Personal Savings Counter */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
              Saved &amp; Checkout Wallet
            </h1>
            <p className="mt-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Saved this month: ${savedThisMonth.toFixed(2)} · All-time: $
              {savedAllTime.toFixed(2)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleAlerts}
            aria-pressed={alertsEnabled}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-95",
              alertsEnabled
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            )}
          >
            {alertsEnabled ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {alertsEnabled ? "Alerts On" : "Enable Alerts"}
          </button>
        </div>

        {/* Sub-Tabs: Saved | Price-Match | Cards */}
        <div
          role="tablist"
          aria-label="Saved sections"
          className="grid grid-cols-3 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "saved"}
            onClick={() => setSubTab("saved")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
              subTab === "saved"
                ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
            )}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "price-match"}
            onClick={() => setSubTab("price-match")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
              subTab === "price-match"
                ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
            )}
          >
            <Scissors className="h-3.5 w-3.5" />
            Price-Match ({clippedFlyers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "cards"}
            onClick={() => setSubTab("cards")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition",
              subTab === "cards"
                ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
            )}
          >
            <CreditCard className="h-3.5 w-3.5" />
            Cards ({loyaltyCards.length})
          </button>
        </div>

        {alertStatus && (
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            {alertStatus}
          </p>
        )}

        {/* ==================== SUB-TAB 1: SAVED ==================== */}
        {subTab === "saved" && (
          <div className="space-y-6">
            {/* Target Price-Drop Droplist */}
            <section>
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <TrendingDown className="h-3.5 w-3.5" />
                Droplist — Target Price Watches ({priceWatches.length})
              </h2>

              {priceWatches.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                  Tap <strong>Track Price</strong> on any item in{" "}
                  <Link
                    href="/compare"
                    className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Compare
                  </Link>{" "}
                  to watch for price drops automatically.
                </div>
              ) : (
                <div className="space-y-2">
                  {priceWatches.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/90"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {w.productName}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Target:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            ≤ ${w.targetPrice.toFixed(2)}
                          </strong>
                          {w.lastSeenPrice !== null && (
                            <span> · Last seen: ${w.lastSeenPrice.toFixed(2)}</span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${w.productName}`}
                        onClick={() => handleRemovePriceWatch(w.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Keyword Watchlist */}
            <section>
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Radar className="h-3.5 w-3.5" />
                Keyword Watchlist ({watchlists.length})
              </h2>

              <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/90">
                <form onSubmit={handleAddKeyword} className="flex gap-2">
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="Add keyword (e.g. Nintendo, Best Buy, air fryer)..."
                    className="h-9 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                  />
                  <button
                    type="submit"
                    disabled={addingKeyword || keywordInput.trim().length < 2}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Watch
                  </button>
                </form>

                {watchlists.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {watchlists.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        {item.keyword}
                        <button
                          type="button"
                          aria-label={`Remove ${item.keyword}`}
                          onClick={() => handleRemoveKeyword(item.id)}
                          className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Pinned Stores */}
            <section>
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Pin className="h-3.5 w-3.5" />
                Pinned Stores ({pinnedStores.length})
              </h2>

              {pinnedStores.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                  Pin your favorite stores from the{" "}
                  <Link
                    href="/stores"
                    className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Stores
                  </Link>{" "}
                  tab for 1-tap access.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {pinnedStores.map((store) => (
                    <div
                      key={store.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/90"
                    >
                      <Link
                        href={`/stores/${encodeURIComponent(store.slug)}`}
                        className="flex min-w-0 flex-1 items-center gap-2.5"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                          {store.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                            {store.name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {store.activeCouponCount ?? 0} active codes
                          </p>
                        </div>
                      </Link>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => togglePinnedStore(store.domain)}
                          aria-label={`Unpin ${store.name}`}
                          className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400"
                        >
                          <Pin className="h-4 w-4" fill="currentColor" />
                        </button>
                        <Link
                          href={`/stores/${encodeURIComponent(store.slug)}`}
                          className="rounded-lg p-1.5 text-zinc-400 hover:text-zinc-700"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Bookmarked Codes */}
            <section>
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Bookmark className="h-3.5 w-3.5" />
                Bookmarked Codes ({bookmarkedCoupons.length})
              </h2>

              {bookmarkedCoupons.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                  Tap the bookmark icon on any code in{" "}
                  <Link
                    href="/"
                    className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Browse
                  </Link>{" "}
                  to save it here.
                </div>
              ) : (
                <div className="space-y-3">
                  {bookmarkedCoupons.map((coupon) => (
                    <CouponCard key={coupon.id} coupon={coupon} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== SUB-TAB 2: PRICE-MATCH CLIPPINGS ==================== */}
        {subTab === "price-match" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Cashier-ready flyer clippings · Available offline
              </p>
              {clippedFlyers.length > 0 && (
                <button
                  type="button"
                  onClick={clearExpiredClips}
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  Clear Expired
                </button>
              )}
            </div>

            {clippedFlyers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                Tap <strong>Clip</strong> on any local weekly flyer item in{" "}
                <Link
                  href="/compare"
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Compare
                </Link>{" "}
                or <strong>Browse → Weekly Flyers</strong> to build your cashier price-match list.
              </div>
            ) : (
              clippedFlyers.map(({ item, used }) => {
                const validUntil = item.validTo
                  ? new Date(item.validTo).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })
                  : "Current week";

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-2xl border bg-white p-3.5 transition dark:bg-zinc-900/90",
                      used
                        ? "border-zinc-200/60 opacity-60 dark:border-zinc-800/60"
                        : "border-zinc-200 dark:border-zinc-800"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={used ? "Mark unused" : "Mark used at checkout"}
                        onClick={() => {
                          toggleClipUsed(item.id);
                          if (!used) {
                            setSavingsPromptItem(item.id);
                            setSavingsAmountDraft("");
                          }
                        }}
                        className={cn(
                          "mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition",
                          used
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                        )}
                      >
                        {used && <Check className="h-3.5 w-3.5" />}
                      </button>

                      {/* Large cashier-ready thumbnail */}
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-zinc-100 text-xs font-bold text-zinc-600">
                            {item.merchant.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                          {item.merchant}
                        </p>
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {item.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-baseline gap-2">
                          {item.currentPrice !== null && (
                            <span className="text-lg font-extrabold text-zinc-950 dark:text-zinc-50">
                              ${item.currentPrice.toFixed(2)}
                            </span>
                          )}
                          {(item.prePriceText || item.saleStory) && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              {[item.prePriceText, item.saleStory].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          Valid through: {validUntil}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-label="Remove clip"
                        onClick={() => toggleClipFlyer(item)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Optional 1-tap savings entry when checked off */}
                    {savingsPromptItem === item.id && used && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = Number.parseFloat(savingsAmountDraft);
                          if (!Number.isNaN(val) && val > 0) {
                            recordSavings(val, `Price-Match: ${item.name}`);
                          }
                          setSavingsPromptItem(null);
                        }}
                        className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800"
                      >
                        <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          <span>Log savings: $</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={savingsAmountDraft}
                            onChange={(e) => setSavingsAmountDraft(e.target.value)}
                            placeholder="3.50"
                            className="h-7 w-20 rounded-lg border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                          />
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            className="h-7 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setSavingsPromptItem(null)}
                            className="text-xs text-zinc-500"
                          >
                            Skip
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* ==================== SUB-TAB 3: OFFLINE LOYALTY CARD WALLET ==================== */}
        {subTab === "cards" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Stored 100% locally on this device · Works offline
              </p>
              <button
                type="button"
                onClick={() => setShowCardForm((v) => !v)}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Card
              </button>
            </div>

            {showCardForm && (
              <form
                onSubmit={handleSaveLoyaltyCard}
                className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/90"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={cardLabel}
                    onChange={(e) => setCardLabel(e.target.value)}
                    placeholder="Card Name (e.g. PC Optimum, Scene+)"
                    className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                  />
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="Card Number"
                    className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={cardFormat}
                    onChange={(e) =>
                      setCardFormat(e.target.value as LoyaltyBarcodeFormat)
                    }
                    className="h-9 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
                  >
                    <option value="CODE128">Code 128 Barcode</option>
                    <option value="EAN13">EAN-13 Barcode</option>
                    <option value="QR">QR Code</option>
                  </select>

                  <div className="flex items-center gap-1.5">
                    {CARD_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        aria-label={c.label}
                        onClick={() => setCardColor(c.value)}
                        style={{ backgroundColor: c.value }}
                        className={cn(
                          "h-6 w-6 rounded-full transition",
                          cardColor === c.value
                            ? "ring-2 ring-zinc-950 ring-offset-2 dark:ring-white"
                            : "opacity-75 hover:opacity-100"
                        )}
                      />
                    ))}
                  </div>

                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Save Card
                  </button>
                </div>
              </form>
            )}

            {loyaltyCards.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                Add PC Optimum, Scene+, Triangle Rewards, or Costco cards for instant offline checkout scanning.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {loyaltyCards.map((card) => (
                  <div
                    key={card.id}
                    style={{ backgroundColor: card.accentColor }}
                    className="relative flex min-h-[112px] cursor-pointer flex-col justify-between rounded-2xl p-4 text-white shadow-md transition active:scale-[0.99]"
                    onClick={() => setActiveCard(card)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{card.label}</p>
                        <p className="text-[10px] uppercase tracking-wider opacity-80">
                          {card.barcodeFormat} · Tap to scan
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${card.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteLoyaltyCard(card.id);
                        }}
                        className="rounded-lg bg-black/20 p-1.5 text-white/90 hover:bg-black/35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="font-mono text-sm font-semibold tracking-widest opacity-95">
                      {card.cardNumber}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {activeCard && (
        <BarcodeModal
          open={Boolean(activeCard)}
          code={activeCard.cardNumber}
          storeName={activeCard.label}
          title="Loyalty Card"
          barcodeFormat={activeCard.barcodeFormat}
          onClose={() => setActiveCard(null)}
        />
      )}
    </>
  );
}
