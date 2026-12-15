import type { RawFeedItem } from "../types";
import { parseRssXml } from "./rss-parser";
import type { CouponProvider, CouponProviderResult } from "./types";

const SLICKDEALS_FRONTPAGE_RSS =
  "https://slickdeals.net/newsearch.php?mode=frontpage&searcharea=deals&searchin=first&rss=1";

/**
 * Slickdeals Frontpage RSS Provider (High-Volume US/Global Deals & Codes).
 * Extracts thumbnails (<img>), prices, and promo codes from post bodies.
 */
export class SlickdealsProvider implements CouponProvider {
  readonly name = "slickdeals" as const;

  async fetch(): Promise<CouponProviderResult> {
    try {
      const res = await fetch(SLICKDEALS_FRONTPAGE_RSS, {
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml",
          "User-Agent": "Mozilla/5.0 (compatible; CodeCheckPWA/1.0)",
        },
        signal: AbortSignal.timeout(9_000),
        cache: "no-store",
      });

      if (!res.ok) return { rawItems: [] };
      const xml = await res.text();
      const entries = parseRssXml(xml).slice(0, 60);

      const rawItems: RawFeedItem[] = entries.map((entry) => ({
        sourceGuid: `slickdeals:${entry.guid || entry.link}`,
        sourceName: "slickdeals",
        sourceUrl: entry.link || SLICKDEALS_FRONTPAGE_RSS,
        title: entry.title,
        body: entry.description,
        regionHint: "US",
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
