import type { DiscountType, FeedSyncOffer } from "../types";
import { normalizeRegion } from "../utils";
import type { CouponProvider, CouponProviderFetchOptions } from "./types";

interface RawExternalOffer {
  store?: string;
  store_name?: string;
  merchant?: string;
  store_domain?: string;
  domain?: string;
  store_url?: string;
  title?: string;
  code?: string;
  coupon_code?: string;
  offer_type?: string;
  type?: string;
  discount_value?: number | string | null;
  min_spend?: number | string | null;
  categories?: string[] | string;
  category?: string;
  region?: string;
  country?: string;
  terms?: string | null;
  description?: string | null;
  url?: string | null;
  smartlink?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  expiry_date?: string | null;
  status?: string;
}

function parseDiscount(
  title: string,
  offerType?: string,
  rawValue?: number | string | null
): { discountType: DiscountType; discountValue: number | null } {
  const normalizedType = (offerType ?? "").toLowerCase();
  const numericVal =
    typeof rawValue === "number"
      ? rawValue
      : typeof rawValue === "string"
        ? Number.parseFloat(rawValue)
        : Number.NaN;

  if (normalizedType.includes("free_ship") || /free\s+ship/i.test(title)) {
    return { discountType: "free_shipping", discountValue: null };
  }
  if (normalizedType.includes("bogo") || /buy\s+1\s+get\s+1|bogo/i.test(title)) {
    return { discountType: "bogo", discountValue: 50 };
  }

  const pctMatch = title.match(/(\d+(?:\.\d+)?)\s*%/);
  if (normalizedType.includes("percent") || pctMatch) {
    return {
      discountType: "percent",
      discountValue: !Number.isNaN(numericVal)
        ? numericVal
        : pctMatch
          ? Number.parseFloat(pctMatch[1])
          : null,
    };
  }

  const fixedMatch = title.match(/\$\s*(\d+(?:\.\d+)?)/);
  if (normalizedType.includes("fixed") || normalizedType.includes("flat") || fixedMatch) {
    return {
      discountType: "fixed",
      discountValue: !Number.isNaN(numericVal)
        ? numericVal
        : fixedMatch
          ? Number.parseFloat(fixedMatch[1])
          : null,
    };
  }

  return {
    discountType: "deal",
    discountValue: !Number.isNaN(numericVal) ? numericVal : null,
  };
}

function parseMinSpend(text: string, rawMin?: number | string | null): number | null {
  if (typeof rawMin === "number" && !Number.isNaN(rawMin)) return rawMin;
  if (typeof rawMin === "string") {
    const parsed = Number.parseFloat(rawMin);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const match = text.match(/(?:min(?:imum)?\.?\s*(?:spend|order)?|orders?\s+of|over)\s*\$?\s*(\d+(?:\.\d+)?)/i);
  return match ? Number.parseFloat(match[1]) : null;
}

function parseStatus(raw?: string): "new" | "updated" | "suspended" | "active" {
  const s = (raw ?? "active").toLowerCase().trim();
  if (s === "suspended" || s === "deleted" || s === "inactive" || s === "expired") {
    return "suspended";
  }
  if (s === "new") return "new";
  if (s === "updated") return "updated";
  return "active";
}

function deriveDomain(storeName: string, rawDomain?: string, rawUrl?: string | null): string {
  if (rawDomain) return rawDomain.toLowerCase().replace(/^www\./, "");
  if (rawUrl) {
    try {
      return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      // fall through
    }
  }
  return `${storeName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;
}

/**
 * LiveFeedAdapter connects to standardized JSON coupon APIs such as
 * LinkMyDeals (https://feed.linkmydeals.com/getOffers/) or CouponAPI.org.
 *
 * Configure via environment variables:
 *   COUPON_FEED_API_URL
 *   COUPON_FEED_API_KEY
 *   COUPON_FEED_PROVIDER_NAME (optional, default: "live-feed")
 */
export class LiveFeedAdapter implements CouponProvider {
  readonly name: string;
  private readonly apiUrl: string;
  private readonly apiKey: string;

  constructor(config?: { apiUrl?: string; apiKey?: string; name?: string }) {
    this.apiUrl = config?.apiUrl ?? process.env.COUPON_FEED_API_URL ?? "";
    this.apiKey = config?.apiKey ?? process.env.COUPON_FEED_API_KEY ?? "";
    this.name = config?.name ?? process.env.COUPON_FEED_PROVIDER_NAME ?? "live-feed";
  }

  isConfigured(): boolean {
    return Boolean(this.apiUrl && this.apiKey);
  }

  async fetchOffers(options?: CouponProviderFetchOptions): Promise<FeedSyncOffer[]> {
    if (!this.isConfigured()) {
      throw new Error(
        "LiveFeedAdapter is not configured. Set COUPON_FEED_API_URL and COUPON_FEED_API_KEY in .env."
      );
    }

    const url = new URL(this.apiUrl);
    url.searchParams.set("API_KEY", this.apiKey);
    url.searchParams.set("format", "json");
    if (options?.since) {
      url.searchParams.set("incremental", "1");
      const epochSec = Math.floor(new Date(options.since).getTime() / 1000);
      if (!Number.isNaN(epochSec)) {
        url.searchParams.set("last_extract", String(epochSec));
      }
    }

    const res = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Live feed request failed (${res.status} ${res.statusText})`);
    }

    const payload = await res.json();
    const rawItems: RawExternalOffer[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.offers)
        ? payload.offers
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

    const offers: FeedSyncOffer[] = [];

    for (const item of rawItems) {
      const store = (item.store ?? item.store_name ?? item.merchant ?? "").trim();
      const code = (item.code ?? item.coupon_code ?? "").trim();
      const title = (item.title ?? "").trim();

      // CodeCheck focuses on copyable promo codes
      if (!store || !code || !title) continue;

      const { discountType, discountValue } = parseDiscount(
        title,
        item.offer_type ?? item.type,
        item.discount_value
      );
      const terms = item.terms ?? item.description ?? null;
      const combinedText = `${title} ${terms ?? ""}`;
      const minSpend = parseMinSpend(combinedText, item.min_spend);
      const rawUrl = item.url ?? item.smartlink ?? null;
      const domain = deriveDomain(store, item.store_domain ?? item.domain, rawUrl);

      const categories = Array.isArray(item.categories)
        ? item.categories
        : typeof item.categories === "string"
          ? item.categories.split(",").map((c) => c.trim()).filter(Boolean)
          : item.category
            ? [item.category]
            : ["electronics"];

      const endDate = item.end_date ?? item.expiry_date ?? null;

      offers.push({
        store,
        store_domain: domain,
        store_url: item.store_url ?? `https://${domain}`,
        title,
        code,
        offer_type: discountType,
        discount_value: discountValue,
        min_spend: minSpend,
        is_sitewide: /sitewide|everything|storewide/i.test(combinedText),
        new_users_only: /new\s+(?:user|customer|member)|first\s+order/i.test(combinedText),
        categories,
        region: normalizeRegion(item.region ?? item.country),
        terms,
        url: rawUrl ?? `https://${domain}`,
        start_date: item.start_date ?? null,
        end_date: endDate,
        is_ongoing: !endDate,
        status: parseStatus(item.status),
        source_network: this.name,
      });
    }

    return offers;
  }
}
