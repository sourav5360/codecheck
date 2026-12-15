import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CouponDTO, DiscountType, Region, SourceName } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s_-]+/g, "");
}

export function slugifyStore(nameOrDomain: string): string {
  return nameOrDomain
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function extractRootDomain(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Try to find a URL inside arbitrary shared text
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const withProtocol = /^https?:\/\//i.test(candidate)
      ? candidate
      : `https://${candidate}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!host.includes(".")) return null;
    // Strip common shopping subdomains (shop., m., store., checkout.)
    const parts = host.split(".");
    if (parts.length > 2) {
      const sld = parts[parts.length - 2];
      const tld = parts[parts.length - 1];
      if (sld === "co" || sld === "com") {
        return parts.slice(-3).join(".");
      }
      return `${sld}.${tld}`;
    }
    return host;
  } catch {
    return null;
  }
}

export function computeSuccessRate(
  successCount: number,
  failCount: number
): number {
  const total = successCount + failCount;
  if (total === 0) return 100;
  return Math.round((successCount / total) * 100);
}

export function shouldAutoDemote(
  successCount: number,
  failCount: number
): boolean {
  const total = successCount + failCount;
  if (total < 5) return false;
  return (successCount / total) * 100 < 40;
}

export function formatDiscountBadge(
  discountType: DiscountType,
  discountValue: number | null,
  computedSavings?: number | null
): string {
  if (typeof computedSavings === "number" && computedSavings > 0) {
    return `Saves $${computedSavings.toFixed(2)}`;
  }

  switch (discountType) {
    case "percent":
      return discountValue ? `${Math.round(discountValue)}% OFF` : "% OFF";
    case "fixed":
      return discountValue
        ? `$${discountValue % 1 === 0 ? discountValue : discountValue.toFixed(2)} OFF`
        : "$ OFF";
    case "free_ship":
      return "FREE SHIP";
    case "bogo":
      return "BOGO";
    default:
      return discountValue ? `$${discountValue} OFF` : "DEAL";
  }
}

/**
 * Computes exact dollar savings for a given cart total, respecting minSpend and maxDiscount.
 * Returns null if cartTotal is below minSpend or savings cannot be calculated in dollars.
 */
export function computeCartSavings(
  coupon: Pick<CouponDTO, "discountType" | "discountValue" | "minSpend" | "maxDiscount">,
  cartTotal: number
): { eligible: boolean; savings: number } {
  if (coupon.minSpend && cartTotal < coupon.minSpend) {
    return { eligible: false, savings: 0 };
  }

  const val = coupon.discountValue ?? 0;
  let savings = 0;

  if (coupon.discountType === "percent" && val > 0) {
    savings = (cartTotal * val) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      savings = Math.min(savings, coupon.maxDiscount);
    }
  } else if (coupon.discountType === "fixed" && val > 0) {
    savings = Math.min(val, cartTotal);
  } else if (coupon.discountType === "free_ship") {
    savings = 0;
  } else if (coupon.discountType === "bogo") {
    savings = cartTotal * 0.25;
  }

  return {
    eligible: true,
    savings: Math.round(savings * 100) / 100,
  };
}

export interface ExpiryDisplay {
  state: "urgent" | "future" | "ongoing" | "expired";
  label: string;
  hoursRemaining: number | null;
}

export function getExpiryDisplay(
  endDate: string | null,
  isOngoing: boolean,
  nowMs: number = Date.now()
): ExpiryDisplay {
  if (!endDate || isOngoing) {
    return {
      state: "ongoing",
      label: "Ongoing · Checked daily",
      hoursRemaining: null,
    };
  }

  const endMs = new Date(endDate).getTime();
  if (Number.isNaN(endMs)) {
    return {
      state: "ongoing",
      label: "Ongoing · Checked daily",
      hoursRemaining: null,
    };
  }

  const diffMs = endMs - nowMs;
  const hoursRemaining = diffMs / (1000 * 60 * 60);

  if (diffMs <= 0) {
    const absHours = Math.abs(hoursRemaining);
    if (absHours < 24) {
      return {
        state: "expired",
        label: `Expired ${Math.max(1, Math.floor(absHours))}h ago`,
        hoursRemaining,
      };
    }
    const days = Math.floor(absHours / 24);
    return {
      state: "expired",
      label: `Expired ${days}d ago`,
      hoursRemaining,
    };
  }

  if (hoursRemaining <= 48) {
    const totalMinutes = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const label =
      hours > 0 ? `Ends in ${hours}h ${minutes}m` : `Ends in ${minutes}m`;
    return {
      state: "urgent",
      label,
      hoursRemaining,
    };
  }

  const formatted = new Date(endMs).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return {
    state: "future",
    label: `Expires ${formatted}`,
    hoursRemaining,
  };
}

export function formatRelativeTime(
  isoDate: string | null,
  nowMs: number = Date.now()
): string {
  if (!isoDate) return "Unverified";
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "Unverified";

  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

export function getEligibilityPills(
  coupon: Pick<CouponDTO, "isSitewide" | "minSpend" | "newUsersOnly" | "isAppExclusive">
): string[] {
  const pills: string[] = [];
  if (coupon.isAppExclusive) {
    pills.push("App-Exclusive / Account-Targeted");
  }
  if (coupon.isSitewide && pills.length < 2) {
    pills.push("Sitewide");
  }
  if (coupon.minSpend && coupon.minSpend > 0 && pills.length < 2) {
    pills.push(
      `Min. $${coupon.minSpend % 1 === 0 ? coupon.minSpend : coupon.minSpend.toFixed(0)}`
    );
  }
  if (coupon.newUsersOnly && pills.length < 2) {
    pills.push("New Users");
  }
  return pills.slice(0, 2);
}

export function normalizeRegion(region?: string | null): Region {
  const r = (region ?? "").trim().toUpperCase();
  if (r === "CA" || r === "CANADA") return "CA";
  if (r === "US" || r === "USA" || r === "UNITED STATES") return "US";
  return "Global";
}

export function slugifyCategory(input: string): string {
  const lower = input.toLowerCase().trim();
  if (lower.includes("electron") || lower.includes("tech")) return "electronics";
  if (lower.includes("home") || lower.includes("house") || lower.includes("furnit"))
    return "household-home";
  if (
    lower.includes("food-delivery") ||
    lower.includes("delivery") ||
    lower.includes("pizza") ||
    lower.includes("fast food") ||
    lower.includes("meal kit") ||
    lower.includes("ubereats") ||
    lower.includes("doordash") ||
    lower.includes("skip")
  )
    return "food-delivery";
  if (lower.includes("grocer") || lower.includes("supermarket") || lower.includes("pantry"))
    return "groceries";
  if (lower.includes("fashion") || lower.includes("apparel") || lower.includes("cloth"))
    return "fashion";
  if (lower.includes("health") || lower.includes("beauty") || lower.includes("skin"))
    return "health-beauty";
  if (lower.includes("travel") || lower.includes("hotel") || lower.includes("flight"))
    return "travel";
  if (lower.includes("auto") || lower.includes("car") || lower.includes("tire"))
    return "automotive";
  if (lower.includes("soft") || lower.includes("saas") || lower.includes("cloud"))
    return "software";
  return lower.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "electronics";
}

export function inferDiscountScore(
  discountType: DiscountType,
  discountValue: number | null
): number {
  const val = discountValue ?? 0;
  switch (discountType) {
    case "percent":
      return val * 2.5;
    case "fixed":
      return val;
    case "bogo":
      return 85;
    case "free_ship":
      return 18;
    default:
      return val || 10;
  }
}

export function formatSourceLabel(source: SourceName): string {
  switch (source) {
    case "discountdb":
      return "DiscountDB";
    case "rfd":
      return "RedFlagDeals";
    case "dealnews":
      return "DealNews";
    case "amazon_drops":
      return "Amazon Drops";
    case "slickdeals":
      return "Slickdeals";
    case "smartcanucks":
      return "SmartCanucks";
    case "youtube":
      return "YouTube";
    case "social":
      return "Social Find · Unverified";
    case "manual":
      return "User Submitted";
    case "email":
      return "Forwarded Email";
    case "seed":
    default:
      return "Verified Feed";
  }
}

export function buildFallbackSearchUrls(storeName: string): {
  redditUrl: string;
  rfdUrl: string;
  xUrl: string;
  tiktokUrl: string;
} {
  const encoded = encodeURIComponent(storeName.trim());
  return {
    redditUrl: `https://www.google.com/search?q=site:reddit.com+%22${encoded}%22+(promo+OR+coupon+OR+discount)+code&tbs=qdr:m`,
    rfdUrl: `https://www.google.com/search?q=site:forums.redflagdeals.com+%22${encoded}%22+(promo+OR+coupon+OR+code)&tbs=qdr:m`,
    xUrl: `https://www.google.com/search?q=site:x.com+%22${encoded}%22+%22promo+code%22&tbs=qdr:w`,
    tiktokUrl: `https://www.google.com/search?q=site:tiktok.com+%22${encoded}%22+%22promo+code%22&tbs=qdr:m`,
  };
}

const LOWVYN_CANADIAN_DOMAINS = new Set([
  "amazon.ca",
  "walmart.ca",
  "bestbuy.ca",
  "canadiantire.ca",
  "canadacomputers.com",
  "newegg.ca",
  "visions.ca",
]);

export function extractAmazonAsin(url: string): { asin: string; isCanada: boolean } | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "amazon.ca" && host !== "amazon.com") return null;
    const match = parsed.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i);
    if (!match?.[1]) return null;
    return {
      asin: match[1].toUpperCase(),
      isCanada: host === "amazon.ca",
    };
  } catch {
    return null;
  }
}

export function getPriceHistoryLinks(productUrl: string | null | undefined): {
  camelUrl: string | null;
  supportsLowvyn: boolean;
} {
  if (!productUrl) return { camelUrl: null, supportsLowvyn: false };

  const amazon = extractAmazonAsin(productUrl);
  const camelUrl = amazon
    ? `https://${amazon.isCanada ? "ca." : ""}camelcamelcamel.com/product/${amazon.asin}`
    : null;

  let supportsLowvyn = false;
  try {
    const host = new URL(productUrl).hostname.toLowerCase().replace(/^www\./, "");
    supportsLowvyn = LOWVYN_CANADIAN_DOMAINS.has(host);
  } catch {
    supportsLowvyn = false;
  }

  return { camelUrl, supportsLowvyn };
}

export function buildPerkFallbackSearchUrl(storeName: string): string {
  const encoded = encodeURIComponent(storeName.trim());
  return `https://www.google.com/search?q=%22${encoded}%22+(%22student+discount%22+OR+%22UNiDAYS%22+OR+%22Student+Beans%22+OR+%22SPC%22+OR+%22first+order+discount%22+OR+%22email+sign+up%22)`;
}

export function buildEmailAlias(baseEmail: string, storeSlug: string): string | null {
  const clean = baseEmail.trim();
  const atIdx = clean.indexOf("@");
  if (atIdx <= 0 || atIdx === clean.length - 1) return null;
  const local = clean.slice(0, atIdx).split("+")[0];
  const domain = clean.slice(atIdx + 1);
  const tag = storeSlug.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `${local}+${tag || "promo"}@${domain}`;
}
