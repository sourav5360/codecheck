import type { ExtractedOffer } from "../types";
import { extractDiscount, extractExpiryDate, extractMinSpend } from "../extractor/regex-extractor";
import { normalizeRegion } from "../utils";
import type { CouponProvider, CouponProviderResult } from "./types";

interface DiscountDbCoupon {
  id?: string | number;
  code?: string;
  title?: string;
  description?: string;
  merchant?: string;
  store?: string;
  domain?: string;
  expires_at?: string | null;
  expiry_date?: string | null;
  end_date?: string | null;
  url?: string | null;
  region?: string;
  working?: boolean;
  upvotes?: number;
  downvotes?: number;
}

/**
 * Provider 1: DiscountDB Open API (JoinSyrup / community store-level codes).
 * Queried on demand when a user opens a store page or searches a domain,
 * cached in PostgreSQL for 6 hours. Fails silently on timeout/rate-limit.
 */
export class DiscountDbProvider implements CouponProvider {
  readonly name = "discountdb" as const;
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = (
      baseUrl ??
      process.env.DISCOUNTDB_API_URL?.trim() ??
      "https://db.joinsyrup.com/api/v1"
    ).replace(/\/$/, "");
  }

  async fetch(options?: { domain?: string }): Promise<CouponProviderResult> {
    const domain = options?.domain?.toLowerCase().replace(/^www\./, "").trim();
    if (!domain) return { offers: [] };

    try {
      const endpoints = [
        `${this.baseUrl}/coupons?domain=${encodeURIComponent(domain)}`,
        `${this.baseUrl}/stores/${encodeURIComponent(domain)}/coupons`,
      ];

      let rawList: DiscountDbCoupon[] = [];
      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, {
            headers: { Accept: "application/json", "User-Agent": "CodeCheckPWA/1.0" },
            signal: AbortSignal.timeout(6_000),
            cache: "no-store",
          });
          if (!res.ok) continue;
          const json = await res.json();
          const list = Array.isArray(json)
            ? json
            : Array.isArray(json?.coupons)
              ? json.coupons
              : Array.isArray(json?.data)
                ? json.data
                : [];
          if (list.length > 0) {
            rawList = list;
            break;
          }
        } catch {
          // Try next endpoint shape or fail silently
        }
      }

      const offers: ExtractedOffer[] = [];
      const prettyStore = domain.split(".")[0];
      const fallbackStoreName = prettyStore.charAt(0).toUpperCase() + prettyStore.slice(1);

      for (const item of rawList) {
        const code = item.code?.trim().toUpperCase();
        if (!code || code.length < 2) continue;

        const title = (item.title ?? item.description ?? `Promo code ${code}`).trim().slice(0, 120);
        const combined = `${title} ${item.description ?? ""}`;
        const { discountType, discountValue, maxDiscount } = extractDiscount(combined);
        const minSpend = extractMinSpend(combined);
        const endDate =
          item.end_date ?? item.expires_at ?? item.expiry_date ?? extractExpiryDate(combined);

        offers.push({
          sourceGuid: `discountdb:${domain}:${item.id ?? code}`,
          store_name: (item.store ?? item.merchant ?? fallbackStoreName).trim(),
          store_domain: domain,
          region: normalizeRegion(item.region ?? (domain.endsWith(".ca") ? "CA" : "Global")),
          category: "electronics",
          offer_type: "code",
          code,
          title,
          discount_type: discountType,
          discount_value: discountValue,
          max_discount: maxDiscount,
          min_spend: minSpend,
          is_sitewide: /sitewide|storewide|everything/i.test(combined),
          new_users_only: /new\s+(?:user|customer)|first\s+order/i.test(combined),
          end_date: endDate,
          terms: item.description?.trim().slice(0, 320) ?? null,
          url: item.url ?? `https://${domain}`,
          source_name: "discountdb",
          source_url: `${this.baseUrl}/coupons?domain=${encodeURIComponent(domain)}`,
          status: "active",
          success_count: Math.max(1, item.upvotes ?? 3),
          fail_count: Math.max(0, item.downvotes ?? 0),
        });
      }

      return { offers };
    } catch {
      return { offers: [] };
    }
  }
}
