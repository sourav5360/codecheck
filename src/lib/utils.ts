import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CouponDTO, DiscountType, Region } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s_-]+/g, "");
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
  discountValue: number | null
): string {
  switch (discountType) {
    case "percent":
      return discountValue ? `${Math.round(discountValue)}% OFF` : "% OFF";
    case "fixed":
      return discountValue ? `$${discountValue % 1 === 0 ? discountValue : discountValue.toFixed(2)} OFF` : "$ OFF";
    case "free_shipping":
      return "FREE SHIP";
    case "bogo":
      return "BOGO";
    case "deal":
    default:
      return discountValue ? `$${discountValue} DEAL` : "DEAL";
  }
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
      hours > 0
        ? `Ends in ${hours}h ${minutes}m`
        : `Ends in ${minutes}m`;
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

export function getEligibilityPills(coupon: Pick<CouponDTO, "isSitewide" | "minSpend" | "newUsersOnly">): string[] {
  const pills: string[] = [];
  if (coupon.isSitewide) {
    pills.push("Sitewide");
  }
  if (coupon.minSpend && coupon.minSpend > 0) {
    pills.push(`Min. $${coupon.minSpend % 1 === 0 ? coupon.minSpend : coupon.minSpend.toFixed(0)}`);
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
  if (lower.includes("home") || lower.includes("house") || lower.includes("furnit")) return "household-home";
  if (lower.includes("grocer") || lower.includes("food") || lower.includes("meal")) return "groceries-food";
  if (lower.includes("fashion") || lower.includes("apparel") || lower.includes("cloth")) return "fashion";
  if (lower.includes("health") || lower.includes("beauty") || lower.includes("skin")) return "health-beauty";
  if (lower.includes("travel") || lower.includes("hotel") || lower.includes("flight")) return "travel";
  if (lower.includes("auto") || lower.includes("car") || lower.includes("tire")) return "automotive";
  if (lower.includes("soft") || lower.includes("saas") || lower.includes("cloud")) return "software";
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
    case "free_shipping":
      return 18;
    default:
      return val || 10;
  }
}
