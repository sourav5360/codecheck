import type { RawFeedItem } from "../types";
import { parseRssXml } from "./rss-parser";
import type { CouponProvider, CouponProviderResult } from "./types";

const DEFAULT_DEALNEWS_RSS = "https://www.dealnews.com/?rss=1";

/**
 * Provider 3: DealNews & Custom RSS Provider (US/Global).
 * Extracts <media:thumbnail>, <enclosure>, or first <img> for product_image_url
 * and unwraps direct merchant product URLs where possible.
 */
export class DealNewsRssProvider implements CouponProvider {
  readonly name = "dealnews" as const;

  async fetch(): Promise<CouponProviderResult> {
    const extraFeeds = (process.env.EXTRA_RSS_FEEDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("http"));

    const feedUrls = [DEFAULT_DEALNEWS_RSS, ...extraFeeds];
    const rawItems: RawFeedItem[] = [];

    for (const feedUrl of feedUrls) {
      try {
        const res = await fetch(feedUrl, {
          headers: {
            Accept: "application/rss+xml, application/xml, text/xml",
            "User-Agent": "CodeCheckPWA/1.0",
          },
          signal: AbortSignal.timeout(8_000),
          cache: "no-store",
        });

        if (!res.ok) continue;
        const xml = await res.text();
        const entries = parseRssXml(xml).slice(0, 25);
        const isCanadian = /smartcanucks|\.ca\b/i.test(feedUrl);

        for (const entry of entries) {
          rawItems.push({
            sourceGuid: `rss:${entry.guid || entry.link}`,
            sourceName: "dealnews",
            sourceUrl: entry.link || feedUrl,
            title: entry.title,
            body: entry.description,
            regionHint: isCanadian ? "CA" : "US",
            productNameHint: entry.title.slice(0, 100),
            productUrlHint: entry.merchantUrl,
            productImageUrlHint: entry.imageUrl,
            publishedAt: entry.pubDate,
          });
        }
      } catch {
        // Individual feed failure never blocks other feeds
      }
    }

    return { rawItems };
  }
}
