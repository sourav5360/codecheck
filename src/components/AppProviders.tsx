"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { CouponDTO, FailureReason, Region } from "@/lib/types";

export interface CopiedCouponSession {
  couponId: string;
  code: string;
  storeName: string;
  copiedAt: number;
}

type CouponUpdateListener = (coupon: CouponDTO, demoted: boolean) => void;

interface AppContextValue {
  region: Region;
  setRegion: (r: Region) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  savedCouponIds: string[];
  toggleSavedCoupon: (couponId: string) => void;
  isCouponSaved: (couponId: string) => boolean;
  pinnedStoreDomains: string[];
  togglePinnedStore: (domain: string) => void;
  isStorePinned: (domain: string) => boolean;
  lastCopied: CopiedCouponSession | null;
  showReturnPrompt: boolean;
  registerCopy: (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => void;
  dismissReturnPrompt: () => void;
  openFeedbackForCoupon: (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => void;
  submitVerification: (
    couponId: string,
    worked: boolean,
    failureReason?: FailureReason | null
  ) => Promise<{ coupon: CouponDTO; demoted: boolean } | null>;
  subscribeCouponUpdate: (listener: CouponUpdateListener) => () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEYS = {
  region: "codecheck:region",
  theme: "codecheck:theme",
  savedCoupons: "codecheck:saved_coupons",
  pinnedStores: "codecheck:pinned_stores",
  lastCopied: "codecheck:last_copied",
};

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState<Region>("Global");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [savedCouponIds, setSavedCouponIds] = useState<string[]>([]);
  const [pinnedStoreDomains, setPinnedStoreDomains] = useState<string[]>([]);
  const [lastCopied, setLastCopied] = useState<CopiedCouponSession | null>(null);
  const [showReturnPrompt, setShowReturnPrompt] = useState(false);
  const [listeners] = useState(() => new Set<CouponUpdateListener>());

  // Hydrate client preferences from localStorage / sessionStorage
  useEffect(() => {
    try {
      const storedRegion = localStorage.getItem(STORAGE_KEYS.region) as Region | null;
      if (storedRegion === "CA" || storedRegion === "US" || storedRegion === "Global") {
        setRegionState(storedRegion);
      }

      const storedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      const resolvedTheme =
        storedTheme === "dark" || storedTheme === "light"
          ? storedTheme
          : prefersDark
            ? "dark"
            : "light";
      setTheme(resolvedTheme);
      document.documentElement.classList.toggle("dark", resolvedTheme === "dark");

      const rawSaved = localStorage.getItem(STORAGE_KEYS.savedCoupons);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) setSavedCouponIds(parsed);
      }

      const rawPinned = localStorage.getItem(STORAGE_KEYS.pinnedStores);
      if (rawPinned) {
        const parsed = JSON.parse(rawPinned);
        if (Array.isArray(parsed)) setPinnedStoreDomains(parsed);
      }

      const rawCopied = sessionStorage.getItem(STORAGE_KEYS.lastCopied);
      if (rawCopied) {
        const parsed = JSON.parse(rawCopied) as CopiedCouponSession;
        if (parsed?.couponId && Date.now() - parsed.copiedAt < 1000 * 60 * 30) {
          setLastCopied(parsed);
        }
      }
    } catch {
      // Ignore storage errors in private browsing
    }

    // Register lightweight PWA service worker
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  // Smart Return-to-App Feedback Loop via visibilitychange
  useEffect(() => {
    let wasHidden = false;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasHidden = true;
        return;
      }

      if (document.visibilityState === "visible" && wasHidden) {
        wasHidden = false;
        try {
          const raw = sessionStorage.getItem(STORAGE_KEYS.lastCopied);
          if (!raw) return;
          const parsed = JSON.parse(raw) as CopiedCouponSession;
          if (parsed?.couponId && Date.now() - parsed.copiedAt < 1000 * 60 * 30) {
            setLastCopied(parsed);
            setShowReturnPrompt(true);
          }
        } catch {
          // ignore
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const setRegion = useCallback((next: Region) => {
    setRegionState(next);
    try {
      localStorage.setItem(STORAGE_KEYS.region, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem(STORAGE_KEYS.theme, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSavedCoupon = useCallback((couponId: string) => {
    setSavedCouponIds((prev) => {
      const next = prev.includes(couponId)
        ? prev.filter((id) => id !== couponId)
        : [couponId, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.savedCoupons, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const togglePinnedStore = useCallback((domain: string) => {
    const clean = domain.toLowerCase();
    setPinnedStoreDomains((prev) => {
      const next = prev.includes(clean)
        ? prev.filter((d) => d !== clean)
        : [clean, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.pinnedStores, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const registerCopy = useCallback(
    (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => {
      const entry: CopiedCouponSession = {
        couponId: coupon.id,
        code: coupon.code,
        storeName: coupon.storeName,
        copiedAt: Date.now(),
      };
      setLastCopied(entry);
      try {
        sessionStorage.setItem(STORAGE_KEYS.lastCopied, JSON.stringify(entry));
      } catch {
        // ignore
      }
    },
    []
  );

  const openFeedbackForCoupon = useCallback(
    (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => {
      registerCopy(coupon);
      setShowReturnPrompt(true);
    },
    [registerCopy]
  );

  const dismissReturnPrompt = useCallback(() => {
    setShowReturnPrompt(false);
    setLastCopied(null);
    try {
      sessionStorage.removeItem(STORAGE_KEYS.lastCopied);
    } catch {
      // ignore
    }
  }, []);

  const subscribeCouponUpdate = useCallback(
    (listener: CouponUpdateListener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [listeners]
  );

  const submitVerification = useCallback(
    async (
      couponId: string,
      worked: boolean,
      failureReason?: FailureReason | null
    ) => {
      try {
        const res = await fetch(`/api/coupons/${encodeURIComponent(couponId)}/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            worked,
            failureReason: worked ? null : (failureReason ?? null),
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { coupon: CouponDTO; demoted: boolean };
        listeners.forEach((fn) => fn(data.coupon, data.demoted));
        return data;
      } catch {
        return null;
      }
    },
    [listeners]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      region,
      setRegion,
      theme,
      toggleTheme,
      savedCouponIds,
      toggleSavedCoupon,
      isCouponSaved: (id) => savedCouponIds.includes(id),
      pinnedStoreDomains,
      togglePinnedStore,
      isStorePinned: (domain) => pinnedStoreDomains.includes(domain.toLowerCase()),
      lastCopied,
      showReturnPrompt,
      registerCopy,
      dismissReturnPrompt,
      openFeedbackForCoupon,
      submitVerification,
      subscribeCouponUpdate,
    }),
    [
      region,
      setRegion,
      theme,
      toggleTheme,
      savedCouponIds,
      toggleSavedCoupon,
      pinnedStoreDomains,
      togglePinnedStore,
      lastCopied,
      showReturnPrompt,
      registerCopy,
      dismissReturnPrompt,
      openFeedbackForCoupon,
      submitVerification,
      subscribeCouponUpdate,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProviders");
  }
  return ctx;
}
