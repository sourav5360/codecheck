"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_MY_PERKS,
  type ClippedFlyerItem,
  type CouponDTO,
  type FailureReason,
  type FlyerItemDTO,
  type LoyaltyCardItem,
  type MyPerksProfile,
  type Region,
  type SavingsEntry,
  type StorePerkDTO,
  type SyncSummary,
} from "@/lib/types";

export interface CopiedCouponSession {
  couponId: string;
  code: string;
  storeName: string;
  copiedAt: number;
}

type CouponUpdateListener = (coupon: CouponDTO, demoted: boolean) => void;
type SyncCompleteListener = () => void;

interface AppContextValue {
  region: Region;
  setRegion: (r: Region) => void;
  postalCode: string;
  setPostalCode: (code: string) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  savedCouponIds: string[];
  toggleSavedCoupon: (couponId: string) => void;
  isCouponSaved: (couponId: string) => boolean;
  pinnedStoreDomains: string[];
  togglePinnedStore: (domain: string) => void;
  isStorePinned: (domain: string) => boolean;
  clippedFlyers: ClippedFlyerItem[];
  toggleClipFlyer: (item: FlyerItemDTO) => void;
  isFlyerClipped: (id: string) => boolean;
  toggleClipUsed: (id: string) => void;
  clearExpiredClips: () => void;
  loyaltyCards: LoyaltyCardItem[];
  saveLoyaltyCard: (card: Omit<LoyaltyCardItem, "id"> & { id?: string }) => void;
  deleteLoyaltyCard: (id: string) => void;
  savedThisMonth: number;
  savedAllTime: number;
  recordSavings: (amount: number, label: string) => void;
  myPerks: MyPerksProfile;
  setMyPerks: (next: MyPerksProfile) => void;
  isPerkEligible: (perk: Pick<StorePerkDTO, "perkType" | "provider">) => boolean;
  isCouponTried: (couponId: string) => boolean;
  lastCopied: CopiedCouponSession | null;
  showReturnPrompt: boolean;
  registerCopy: (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => void;
  dismissReturnPrompt: () => void;
  submitVerification: (
    couponId: string,
    worked: boolean,
    failureReason?: FailureReason | null
  ) => Promise<{ coupon: CouponDTO; demoted: boolean } | null>;
  subscribeCouponUpdate: (listener: CouponUpdateListener) => () => void;
  lastSyncAt: string | null;
  lastSyncSummary: SyncSummary | null;
  refreshingFeeds: boolean;
  refreshMessage: string | null;
  triggerManualRefresh: () => Promise<void>;
  subscribeSyncComplete: (listener: SyncCompleteListener) => () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const TRIED_TTL_MS = 30 * 60 * 1000; // 30-minute session TTL

const STORAGE_KEYS = {
  region: "codecheck:region",
  postalCode: "codecheck:postal_code",
  theme: "codecheck:theme",
  savedCoupons: "codecheck:saved_coupons",
  pinnedStores: "codecheck:pinned_stores",
  clippedFlyers: "codecheck:clipped_flyers",
  loyaltyCards: "codecheck:loyalty_cards",
  savingsLog: "codecheck:savings_log",
  myPerks: "codecheck:my_perks",
  lastCopied: "codecheck:last_copied",
  triedMap: "codecheck:tried_map",
};

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState<Region>("Global");
  const [postalCode, setPostalCodeState] = useState<string>("M5V3A8");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [savedCouponIds, setSavedCouponIds] = useState<string[]>([]);
  const [pinnedStoreDomains, setPinnedStoreDomains] = useState<string[]>([]);
  const [clippedFlyers, setClippedFlyers] = useState<ClippedFlyerItem[]>([]);
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCardItem[]>([]);
  const [savingsLog, setSavingsLog] = useState<SavingsEntry[]>([]);
  const [myPerks, setMyPerksState] = useState<MyPerksProfile>(DEFAULT_MY_PERKS);
  const [triedMap, setTriedMap] = useState<Record<string, number>>({});
  const [lastCopied, setLastCopied] = useState<CopiedCouponSession | null>(null);
  const [showReturnPrompt, setShowReturnPrompt] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncSummary | null>(null);
  const [refreshingFeeds, setRefreshingFeeds] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  const [listeners] = useState(() => new Set<CouponUpdateListener>());
  const [syncListeners] = useState(() => new Set<SyncCompleteListener>());

  useEffect(() => {
    try {
      const storedRegion = localStorage.getItem(STORAGE_KEYS.region) as Region | null;
      if (storedRegion === "CA" || storedRegion === "US" || storedRegion === "Global") {
        setRegionState(storedRegion);
      }

      const storedPostal = localStorage.getItem(STORAGE_KEYS.postalCode);
      if (storedPostal && /^[A-Z0-9]{5,6}$/.test(storedPostal)) {
        setPostalCodeState(storedPostal);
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

      const rawClips = localStorage.getItem(STORAGE_KEYS.clippedFlyers);
      if (rawClips) {
        const parsed = JSON.parse(rawClips);
        if (Array.isArray(parsed)) setClippedFlyers(parsed);
      }

      const rawCards = localStorage.getItem(STORAGE_KEYS.loyaltyCards);
      if (rawCards) {
        const parsed = JSON.parse(rawCards);
        if (Array.isArray(parsed)) setLoyaltyCards(parsed);
      }

      const rawSavings = localStorage.getItem(STORAGE_KEYS.savingsLog);
      if (rawSavings) {
        const parsed = JSON.parse(rawSavings);
        if (Array.isArray(parsed)) setSavingsLog(parsed);
      }

      const rawPerks = localStorage.getItem(STORAGE_KEYS.myPerks);
      if (rawPerks) {
        const parsed = JSON.parse(rawPerks) as Partial<MyPerksProfile>;
        setMyPerksState({
          ...DEFAULT_MY_PERKS,
          ...parsed,
          studentProviders: {
            ...DEFAULT_MY_PERKS.studentProviders,
            ...(parsed.studentProviders ?? {}),
          },
          membershipProviders: {
            ...DEFAULT_MY_PERKS.membershipProviders,
            ...(parsed.membershipProviders ?? {}),
          },
        });
      }

      const rawTried = sessionStorage.getItem(STORAGE_KEYS.triedMap);
      if (rawTried) {
        const parsed = JSON.parse(rawTried) as Record<string, number>;
        const now = Date.now();
        const fresh: Record<string, number> = {};
        for (const [id, ts] of Object.entries(parsed)) {
          if (typeof ts === "number" && now - ts < TRIED_TTL_MS) {
            fresh[id] = ts;
          }
        }
        setTriedMap(fresh);
      }

      const rawCopied = sessionStorage.getItem(STORAGE_KEYS.lastCopied);
      if (rawCopied) {
        const parsed = JSON.parse(rawCopied) as CopiedCouponSession;
        if (parsed?.couponId && Date.now() - parsed.copiedAt < TRIED_TTL_MS) {
          setLastCopied(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Fetch last sync timestamp for header Refresh button
    fetch("/api/sync/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.lastSyncAt) setLastSyncAt(d.lastSyncAt);
        if (d?.lastSummary) setLastSyncSummary(d.lastSummary);
      })
      .catch(() => undefined);

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  // Return-to-app feedback loop via visibilitychange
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
          if (parsed?.couponId && Date.now() - parsed.copiedAt < TRIED_TTL_MS) {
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

  const setPostalCode = useCallback((raw: string) => {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(clean) || /^\d{5}$/.test(clean)) {
      setPostalCodeState(clean);
      try {
        localStorage.setItem(STORAGE_KEYS.postalCode, clean);
      } catch {
        // ignore
      }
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

  const toggleClipFlyer = useCallback((item: FlyerItemDTO) => {
    setClippedFlyers((prev) => {
      const exists = prev.some((c) => c.item.id === item.id);
      const next = exists
        ? prev.filter((c) => c.item.id !== item.id)
        : [{ item, used: false, clippedAt: Date.now() }, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.clippedFlyers, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleClipUsed = useCallback((id: string) => {
    setClippedFlyers((prev) => {
      const next = prev.map((c) =>
        c.item.id === id ? { ...c, used: !c.used } : c
      );
      try {
        localStorage.setItem(STORAGE_KEYS.clippedFlyers, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearExpiredClips = useCallback(() => {
    const now = Date.now();
    setClippedFlyers((prev) => {
      const next = prev.filter((c) => {
        if (!c.item.validTo) return true;
        const ts = new Date(c.item.validTo).getTime();
        return Number.isNaN(ts) || ts > now;
      });
      try {
        localStorage.setItem(STORAGE_KEYS.clippedFlyers, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const saveLoyaltyCard = useCallback(
    (card: Omit<LoyaltyCardItem, "id"> & { id?: string }) => {
      setLoyaltyCards((prev) => {
        const id = card.id ?? `card_${Date.now()}`;
        const nextCard: LoyaltyCardItem = {
          id,
          label: card.label.trim(),
          cardNumber: card.cardNumber.trim(),
          barcodeFormat: card.barcodeFormat,
          accentColor: card.accentColor,
        };
        const exists = prev.some((c) => c.id === id);
        const next = exists
          ? prev.map((c) => (c.id === id ? nextCard : c))
          : [nextCard, ...prev];
        try {
          localStorage.setItem(STORAGE_KEYS.loyaltyCards, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const deleteLoyaltyCard = useCallback((id: string) => {
    setLoyaltyCards((prev) => {
      const next = prev.filter((c) => c.id !== id);
      try {
        localStorage.setItem(STORAGE_KEYS.loyaltyCards, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const recordSavings = useCallback((amount: number, label: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    setSavingsLog((prev) => {
      const entry: SavingsEntry = {
        id: `sav_${Date.now()}`,
        amount: Math.round(amount * 100) / 100,
        label,
        createdAt: Date.now(),
      };
      const next = [entry, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.savingsLog, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const { savedThisMonth, savedAllTime } = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let monthTotal = 0;
    let allTotal = 0;
    for (const entry of savingsLog) {
      allTotal += entry.amount;
      if (entry.createdAt >= monthStart) monthTotal += entry.amount;
    }
    return {
      savedThisMonth: Math.round(monthTotal * 100) / 100,
      savedAllTime: Math.round(allTotal * 100) / 100,
    };
  }, [savingsLog]);

  const setMyPerks = useCallback((next: MyPerksProfile) => {
    setMyPerksState(next);
    try {
      localStorage.setItem(STORAGE_KEYS.myPerks, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const isPerkEligible = useCallback(
    (perk: Pick<StorePerkDTO, "perkType" | "provider">) => {
      const prov = perk.provider.toLowerCase();
      switch (perk.perkType) {
        case "student": {
          if (!myPerks.student) return false;
          if (prov.includes("unidays")) return myPerks.studentProviders.unidays;
          if (prov.includes("student beans")) return myPerks.studentProviders.studentBeans;
          if (prov.includes("spc")) return myPerks.studentProviders.spc;
          return myPerks.studentProviders.directSchool;
        }
        case "email_signup":
        case "sms_signup":
          return myPerks.emailSms;
        case "first_app":
          return myPerks.firstApp;
        case "membership_epp": {
          if (!myPerks.membershipsEpp) return false;
          if (prov.includes("caa") || prov.includes("aaa"))
            return myPerks.membershipProviders.caaAaa;
          if (prov.includes("epp")) return myPerks.membershipProviders.employerEpp;
          if (prov.includes("costco")) return myPerks.membershipProviders.costco;
          if (prov.includes("prime")) return myPerks.membershipProviders.prime;
          return true;
        }
        case "birthday":
          return myPerks.birthday;
        default:
          return true;
      }
    },
    [myPerks]
  );

  const registerCopy = useCallback(
    (coupon: Pick<CouponDTO, "id" | "code"> & { storeName: string }) => {
      const now = Date.now();
      const entry: CopiedCouponSession = {
        couponId: coupon.id,
        code: coupon.code,
        storeName: coupon.storeName,
        copiedAt: now,
      };
      setLastCopied(entry);
      setTriedMap((prev) => {
        const next: Record<string, number> = { ...prev, [coupon.id]: now };
        try {
          sessionStorage.setItem(STORAGE_KEYS.triedMap, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      try {
        sessionStorage.setItem(STORAGE_KEYS.lastCopied, JSON.stringify(entry));
      } catch {
        // ignore
      }
    },
    []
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

  const subscribeSyncComplete = useCallback(
    (listener: SyncCompleteListener) => {
      syncListeners.add(listener);
      return () => {
        syncListeners.delete(listener);
      };
    },
    [syncListeners]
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

  const triggerManualRefresh = useCallback(async () => {
    if (refreshingFeeds) return;
    setRefreshingFeeds(true);
    setRefreshMessage(null);
    try {
      const res = await fetch("/api/sync/manual", { method: "POST" });
      const data = await res.json();
      if (res.status === 429) {
        setRefreshMessage(data.error ?? "Recently refreshed. Try again in a few minutes.");
      } else if (res.ok) {
        if (data.lastSyncAt) setLastSyncAt(data.lastSyncAt);
        if (Array.isArray(data.sources)) setLastSyncSummary(data as SyncSummary);
        setRefreshMessage(
          data.codesAdded > 0
            ? `Added ${data.codesAdded} new deal${data.codesAdded === 1 ? "" : "s"}`
            : "Feeds up to date"
        );
        syncListeners.forEach((fn) => fn());
      } else {
        setRefreshMessage("Refresh failed — using cached codes");
      }
    } catch {
      setRefreshMessage("Offline — using cached codes");
    } finally {
      setRefreshingFeeds(false);
      setTimeout(() => setRefreshMessage(null), 3500);
    }
  }, [refreshingFeeds, syncListeners]);

  const isCouponTried = useCallback(
    (couponId: string) => {
      const ts = triedMap[couponId];
      return Boolean(ts && Date.now() - ts < TRIED_TTL_MS);
    },
    [triedMap]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      region,
      setRegion,
      postalCode,
      setPostalCode,
      theme,
      toggleTheme,
      savedCouponIds,
      toggleSavedCoupon,
      isCouponSaved: (id) => savedCouponIds.includes(id),
      pinnedStoreDomains,
      togglePinnedStore,
      isStorePinned: (domain) => pinnedStoreDomains.includes(domain.toLowerCase()),
      clippedFlyers,
      toggleClipFlyer,
      isFlyerClipped: (id) => clippedFlyers.some((c) => c.item.id === id),
      toggleClipUsed,
      clearExpiredClips,
      loyaltyCards,
      saveLoyaltyCard,
      deleteLoyaltyCard,
      savedThisMonth,
      savedAllTime,
      recordSavings,
      myPerks,
      setMyPerks,
      isPerkEligible,
      isCouponTried,
      lastCopied,
      showReturnPrompt,
      registerCopy,
      dismissReturnPrompt,
      submitVerification,
      subscribeCouponUpdate,
      lastSyncAt,
      lastSyncSummary,
      refreshingFeeds,
      refreshMessage,
      triggerManualRefresh,
      subscribeSyncComplete,
    }),
    [
      region,
      setRegion,
      postalCode,
      setPostalCode,
      theme,
      toggleTheme,
      savedCouponIds,
      toggleSavedCoupon,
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
      myPerks,
      setMyPerks,
      isPerkEligible,
      isCouponTried,
      lastCopied,
      showReturnPrompt,
      registerCopy,
      dismissReturnPrompt,
      submitVerification,
      subscribeCouponUpdate,
      lastSyncAt,
      lastSyncSummary,
      refreshingFeeds,
      refreshMessage,
      triggerManualRefresh,
      subscribeSyncComplete,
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
