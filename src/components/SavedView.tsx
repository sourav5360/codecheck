"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, Bookmark, ChevronRight, Pin, Plus, Radar, X } from "lucide-react";
import type { CouponDTO, StoreDTO, WatchlistDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./AppProviders";
import { TopBar } from "./TopBar";
import { CouponCard } from "./CouponCard";

interface SavedViewProps {
  allCoupons: CouponDTO[];
  allStores: StoreDTO[];
  initialWatchlists: WatchlistDTO[];
}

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
}: SavedViewProps) {
  const {
    region,
    savedCouponIds,
    pinnedStoreDomains,
    togglePinnedStore,
    subscribeCouponUpdate,
  } = useApp();

  const [coupons, setCoupons] = useState(allCoupons);
  const [watchlists, setWatchlists] = useState<WatchlistDTO[]>(initialWatchlists);
  const [keywordInput, setKeywordInput] = useState("");
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [alertStatus, setAlertStatus] = useState<string | null>(null);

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
      setAlertStatus("Expiry alerts turned off.");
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
          // Register as watchlist subscriber + per-coupon 24h expiry alerts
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
        // Keep local toggle active even if pushManager is unavailable
      }
    }

    setAlertsEnabled(true);
    try {
      localStorage.setItem("codecheck:expiry_alerts", "true");
    } catch {
      // ignore
    }
    setAlertStatus(
      expiringSaved.length > 0
        ? `24h expiry alerts enabled for ${expiringSaved.length} saved code${expiringSaved.length === 1 ? "" : "s"}.`
        : "24h expiry alerts enabled for future saved codes."
    );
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

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-3xl space-y-6 px-3.5 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
              Saved
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Cached locally for offline &amp; in-store access. No login required.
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
            {alertsEnabled ? "24h Alerts On" : "Expiry Alerts"}
          </button>
        </div>

        {alertStatus && (
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            {alertStatus}
          </p>
        )}

        {/* Keyword Watchlist Alerts */}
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

            {watchlists.length > 0 ? (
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
            ) : (
              <p className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Matched automatically on every daily or manual feed sync.
              </p>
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
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Pin your favorite stores from the{" "}
                <Link
                  href="/stores"
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Stores
                </Link>{" "}
                tab for 1-tap access before checkout.
              </p>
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
                      className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                    >
                      <Pin className="h-4 w-4" fill="currentColor" />
                    </button>
                    <Link
                      href={`/stores/${encodeURIComponent(store.slug)}`}
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tap the bookmark icon on any code in{" "}
                <Link
                  href="/"
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Browse
                </Link>{" "}
                to save it here for checkout.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bookmarkedCoupons.map((coupon) => (
                <CouponCard key={coupon.id} coupon={coupon} />
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
