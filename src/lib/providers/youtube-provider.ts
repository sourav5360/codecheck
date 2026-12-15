import type { RawFeedItem } from "../types";
import { unwrapRedirectUrl } from "../extractor/og-image";
import type { CouponProvider, CouponProviderResult } from "./types";

const TARGETED_QUERIES = [
  '"promo code" OR "discount code" tech review',
  '"promo code" OR "discount code" software VPN review',
  '"use code" electronics review 2026',
  '"coupon code" lifestyle OR home review',
];

const PROMO_KEYWORD_REGEX =
  /\b(?:promo\s*code|discount\s*code|coupon\s*code|use\s+code|code\s*[:#]|%\s*off|\$\d+\s*off)\b/i;

function extractProductLinkFromDescription(description: string): string | null {
  const lines = description.split(/\r?\n/);
  // Prefer a URL on the same line (or adjacent line) as promo keywords
  for (let i = 0; i < lines.length; i++) {
    if (PROMO_KEYWORD_REGEX.test(lines[i])) {
      const windowText = [lines[i - 1] ?? "", lines[i], lines[i + 1] ?? ""].join(" ");
      const match = windowText.match(/https?:\/\/[^\s"'<>)]+/i);
      if (match?.[0] && !/youtube\.com|youtu\.be|instagram\.com|twitter\.com|x\.com|tiktok\.com/i.test(match[0])) {
        return unwrapRedirectUrl(match[0]);
      }
    }
  }
  return null;
}

/**
 * Provider 4: YouTube Creator Code Provider.
 * - Saves snippet.thumbnails.medium.url as fallback thumbnail.
 * - Extracts any product/sponsor link paired with the promo code in the description.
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

        if (!id || !PROMO_KEYWORD_REGEX.test(description)) continue;

        const thumbnailUrl = snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url ?? null;
        const productUrl = extractProductLinkFromDescription(description);

        rawItems.push({
          sourceGuid: `youtube:${id}`,
          sourceName: "youtube",
          sourceUrl: `https://www.youtube.com/watch?v=${id}`,
          title,
          body: description.slice(0, 1500),
          regionHint: "Global",
          productNameHint: title.slice(0, 100),
          productUrlHint: productUrl,
          productImageUrlHint: thumbnailUrl,
          publishedAt: snippet?.publishedAt ?? null,
        });
      }

      return { rawItems };
    } catch {
      return { rawItems: [] };
    }
  }
}
