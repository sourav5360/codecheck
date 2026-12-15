import type { RawFeedItem } from "../types";
import type { CouponProvider, CouponProviderResult } from "./types";

const TARGETED_QUERIES = [
  '"promo code" OR "discount code" tech review',
  '"promo code" OR "discount code" software VPN review',
  '"use code" electronics review 2026',
  '"coupon code" lifestyle OR home review',
];

const PROMO_KEYWORD_REGEX =
  /\b(?:promo\s*code|discount\s*code|coupon\s*code|use\s+code|code\s*[:#]|%\s*off|\$\d+\s*off)\b/i;

/**
 * Provider 4: YouTube Creator Code Provider.
 * - Activated only when YOUTUBE_API_KEY is set.
 * - Caps search.list to <= 5 calls/sync (past 7 days) to stay well under the 100/day quota.
 * - Batches up to 50 video IDs into a single videos.list?part=snippet call (1 quota unit)
 *   to read full untruncated descriptions, then filters for promo keywords.
 */
export class YouTubeCreatorProvider implements CouponProvider {
  readonly name = "youtube" as const;

  isConfigured(): boolean {
    return Boolean(process.env.YOUTUBE_API_KEY?.trim());
  }

  async fetch(): Promise<CouponProviderResult> {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) return { rawItems: [] };

    const publishedAfter = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const videoIds = new Set<string>();

    // Max 5 search.list calls per sync
    for (const query of TARGETED_QUERIES.slice(0, 5)) {
      try {
        const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
        searchUrl.searchParams.set("part", "id");
        searchUrl.searchParams.set("type", "video");
        searchUrl.searchParams.set("order", "date");
        searchUrl.searchParams.set("maxResults", "12");
        searchUrl.searchParams.set("publishedAfter", publishedAfter);
        searchUrl.searchParams.set("q", query);
        searchUrl.searchParams.set("key", apiKey);

        const res = await fetch(searchUrl.toString(), {
          signal: AbortSignal.timeout(8_000),
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = await res.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        for (const item of items) {
          const id = item?.id?.videoId;
          if (typeof id === "string") videoIds.add(id);
        }
      } catch {
        // Fail gracefully per query
      }
    }

    const batchedIds = Array.from(videoIds).slice(0, 50);
    if (batchedIds.length === 0) return { rawItems: [] };

    // Single videos.list call (1 quota unit) for full untruncated descriptions
    try {
      const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      videosUrl.searchParams.set("part", "snippet");
      videosUrl.searchParams.set("id", batchedIds.join(","));
      videosUrl.searchParams.set("key", apiKey);

      const res = await fetch(videosUrl.toString(), {
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      if (!res.ok) return { rawItems: [] };

      const data = await res.json();
      const videos = Array.isArray(data?.items) ? data.items : [];
      const rawItems: RawFeedItem[] = [];

      for (const v of videos) {
        const id = v?.id;
        const snippet = v?.snippet;
        const description = typeof snippet?.description === "string" ? snippet.description : "";
        const title = typeof snippet?.title === "string" ? snippet.title : "";

        // Pass only descriptions containing promo keywords to the extractor
        if (!id || !PROMO_KEYWORD_REGEX.test(description)) continue;

        rawItems.push({
          sourceGuid: `youtube:${id}`,
          sourceName: "youtube",
          sourceUrl: `https://www.youtube.com/watch?v=${id}`,
          title,
          body: description.slice(0, 1500),
          regionHint: "Global",
          publishedAt: snippet?.publishedAt ?? null,
        });
      }

      return { rawItems };
    } catch {
      return { rawItems: [] };
    }
  }
}
