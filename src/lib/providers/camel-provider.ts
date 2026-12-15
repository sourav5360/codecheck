import type { ExtractedOffer } from "../types";
import { parseRssXml } from "./rss-parser";
import type { CouponProvider, CouponProviderResult } from "./types";

const CAMEL_CA_TOP_DROPS_RSS = "https://ca.camelcamelcamel.com/top_drops/feed";

/**
 * Amazon.ca Top Price Drops Provider (CamelCamelCamel RSS):
 * Parses "[Product Name] - down X% ($Y) to $New from $Old" via pure regex — 0 LLM tokens!
 */
export class AmazonDropsProvider implements CouponProvider {
  readonly name = "amazon_drops" as const;

  async fetch(): Promise<CouponProviderResult> {
    try {
      const res = await fetch(CAMEL_CA_TOP_DROPS_RSS, {
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml",
          "User-Agent": "Mozilla/5.0 (compatible; CodeCheckPWA/1.0)",
        },
        signal: AbortSignal.timeout(9_000),
        cache: "no-store",
      });

      if (!res.ok) return { offers: [] };
      const xml = await res.text();
      const entries = parseRssXml(xml).slice(0, 50);
      const offers: ExtractedOffer[] = [];

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        // Pattern: "Product Name - down 35% ($45.00) to $84.99 from $129.99"
        const match = entry.title.match(
          /^(.+?)\s*[-–]\s*down\s+(\d+(?:\.\d+)?)%.*?(?:to\s+\$?([\d,]+(?:\.\d+)?))?(?:\s+from\s+\$?([\d,]+(?:\.\d+)?))?/i
        );

        const productName = (match?.[1] ?? entry.title).trim().slice(0, 110);
        const pctDrop = match?.[2] ? Number.parseFloat(match[2]) : null;
        const salePrice = match?.[3]
          ? Number.parseFloat(match[3].replace(/,/g, ""))
          : null;
        const originalPrice = match?.[4]
          ? Number.parseFloat(match[4].replace(/,/g, ""))
          : null;

        const asinMatch = `${entry.link} ${entry.guid}`.match(
          /\/product\/([A-Z0-9]{10})|\/dp\/([A-Z0-9]{10})/i
        );
        const asin = (asinMatch?.[1] ?? asinMatch?.[2] ?? "").toUpperCase();
        const productUrl = asin
          ? `https://www.amazon.ca/dp/${asin}`
          : entry.merchantUrl ?? entry.link;

        const codeKey = asin
          ? `AMZDROP-${asin}`
          : `AMZDROP-${entry.guid.slice(-8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;

        const priceSummary =
          salePrice && originalPrice
            ? `$${salePrice.toFixed(2)} (was $${originalPrice.toFixed(2)})`
            : salePrice
              ? `Now $${salePrice.toFixed(2)}`
              : "Top Amazon.ca Price Drop";

        offers.push({
          sourceGuid: `camel:${asin || entry.guid || i}`,
          store_name: "Amazon.ca",
          store_domain: "amazon.ca",
          region: "CA",
          category: "electronics",
          offer_type: "deal",
          code: codeKey,
          title: `${productName} — ${priceSummary}`,
          product_name: productName,
          product_url: productUrl,
          product_image_url: entry.imageUrl,
          discount_type: "percent",
          discount_value: pctDrop ?? 20,
          sale_price: salePrice,
          original_price: originalPrice,
          max_discount: null,
          min_spend: null,
          is_sitewide: false,
          new_users_only: false,
          end_date: null,
          terms: entry.description.slice(0, 260) || "Live Amazon.ca price drop detected via CamelCamelCamel.",
          url: productUrl,
          source_name: "amazon_drops",
          source_url: entry.link || CAMEL_CA_TOP_DROPS_RSS,
          status: "active",
          success_count: 10,
          fail_count: 0,
        });
      }

      return { offers };
    } catch {
      return { offers: [] };
    }
  }
}
