import type { RawFeedItem } from "../types";
import { parseRssXml } from "./rss-parser";
import type { CouponProvider, CouponProviderResult } from "./types";

interface RfdTopic {
  topic_id?: string | number;
  id?: string | number;
  title?: string;
  dealer_name?: string;
  offer?: {
    dealer_name?: string;
    url?: string;
    savings?: string;
    expires_at?: string;
  };
  web_path?: string;
  url?: string;
  body?: string;
  excerpt?: string;
  post_time?: string;
}

const DEFAULT_RFD_JSON = "https://rfd-fyi.pages.dev/topics.json";
const DEFAULT_RFD_RSS = "https://forums.redflagdeals.com/feed/forum/9";

/**
 * Provider 2: RedFlagDeals JSON + RSS Provider (Canada).
 * Primary: pre-parsed JSON endpoint (RFD_TOPICS_URL).
 * Fallback: official RedFlagDeals Hot Deals RSS feed.
 */
export class RedFlagDealsProvider implements CouponProvider {
  readonly name = "rfd" as const;

  async fetch(): Promise<CouponProviderResult> {
    const jsonUrl = process.env.RFD_TOPICS_URL?.trim() || DEFAULT_RFD_JSON;

    // Primary: JSON endpoint
    try {
      const res = await fetch(jsonUrl, {
        headers: { Accept: "application/json", "User-Agent": "CodeCheckPWA/1.0" },
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });

      if (res.ok) {
        const data = await res.json();
        const topics: RfdTopic[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.topics)
            ? data.topics
            : Array.isArray(data?.data)
              ? data.data
              : [];

        if (topics.length > 0) {
          const rawItems: RawFeedItem[] = topics.slice(0, 40).map((t, idx) => {
            const id = String(t.topic_id ?? t.id ?? idx);
            const url =
              t.url ??
              (t.web_path ? `https://forums.redflagdeals.com${t.web_path}` : DEFAULT_RFD_RSS);
            const dealer = t.offer?.dealer_name ?? t.dealer_name;
            const bodyParts = [t.offer?.savings, t.body, t.excerpt, t.offer?.expires_at]
              .filter(Boolean)
              .join(" · ");

            return {
              sourceGuid: `rfd:${id}`,
              sourceName: "rfd",
              sourceUrl: url,
              title: (t.title ?? "").trim(),
              body: bodyParts,
              regionHint: "CA",
              storeNameHint: dealer,
              productNameHint: (t.title ?? "").replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 100) || null,
              productUrlHint: t.offer?.url ?? null,
              publishedAt: t.post_time ?? null,
            };
          });

          return { rawItems };
        }
      }
    } catch {
      // Fall through to RSS fallback
    }

    // Fallback: RedFlagDeals Hot Deals RSS
    try {
      const res = await fetch(DEFAULT_RFD_RSS, {
        headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "CodeCheckPWA/1.0" },
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });

      if (!res.ok) return { rawItems: [] };
      const xml = await res.text();
      const entries = parseRssXml(xml).slice(0, 30);

      const rawItems: RawFeedItem[] = entries.map((e) => ({
        sourceGuid: `rfd-rss:${e.guid || e.link || e.title}`,
        sourceName: "rfd",
        sourceUrl: e.link || DEFAULT_RFD_RSS,
        title: e.title,
        body: e.description,
        regionHint: "CA",
        productNameHint: e.title.replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 100) || null,
        productUrlHint: e.merchantUrl,
        productImageUrlHint: e.imageUrl,
        publishedAt: e.pubDate,
      }));

      return { rawItems };
    } catch {
      return { rawItems: [] };
    }
  }
}
