import type { RawFeedItem } from "../types";
import { parseRssXml } from "./rss-parser";
import type { CouponProvider, CouponProviderResult } from "./types";

const SMARTCANUCKS_RSS = "https://smartcanucks.ca/feed";

/**
 * SmartCanucks RSS Provider (Canadian Retail Deals & Printable/Online Coupons).
 */
export class SmartCanucksProvider implements CouponProvider {
  readonly name = "smartcanucks" as const;

  async fetch(): Promise<CouponProviderResult> {
    try {
      const res = await fetch(SMARTCANUCKS_RSS, {
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml",
          "User-Agent": "Mozilla/5.0 (compatible; CodeCheckPWA/1.0)",
        },
        signal: AbortSignal.timeout(9_000),
        cache: "no-store",
      });

      if (!res.ok) return { rawItems: [] };
      const xml = await res.text();
      const entries = parseRssXml(xml).slice(0, 35);

      const rawItems: RawFeedItem[] = entries.map((entry) => ({
        sourceGuid: `smartcanucks:${entry.guid || entry.link}`,
        sourceName: "smartcanucks",
        sourceUrl: entry.link || SMARTCANUCKS_RSS,
        title: entry.title,
        body: entry.description,
        regionHint: "CA",
        productNameHint: entry.title.slice(0, 100),
        productUrlHint: entry.merchantUrl,
        productImageUrlHint: entry.imageUrl,
        publishedAt: entry.pubDate,
      }));

      return { rawItems };
    } catch {
      return { rawItems: [] };
    }
  }
}
