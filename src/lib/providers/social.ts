import type { ExtractedOffer, RawFeedItem, Region } from "../types";
import { extractOffersFromFeedItems } from "../extractor/llm-extractor";
import {
  getCachedProductSearch,
  setCachedProductSearch,
} from "../db/repository";

export interface SocialCodeResult {
  code: string;
  title: string;
  discountType: string;
  discountValue: number | null;
  minSpend: number | null;
  endDate: string | null;
  terms: string | null;
  sourceUrl: string | null;
  platform: "Reddit" | "X" | "TikTok" | "Social";
  label: "Social Find · Unverified";
}

export interface SocialSearchResponse {
  store: string;
  region: Region;
  provider: "serpapi" | "serper" | "unconfigured";
  cached: boolean;
  codes: SocialCodeResult[];
  message?: string;
}

interface OrganicSnippet {
  title: string;
  link: string;
  snippet: string;
}

function detectPlatform(url: string | null | undefined): SocialCodeResult["platform"] {
  const u = (url ?? "").toLowerCase();
  if (u.includes("reddit.com")) return "Reddit";
  if (u.includes("x.com") || u.includes("twitter.com")) return "X";
  if (u.includes("tiktok.com")) return "TikTok";
  return "Social";
}

async function querySerpApiSocial(
  query: string,
  region: Region
): Promise<OrganicSnippet[] | null> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) return null;

  const isCA = region === "CA";
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", query);
  url.searchParams.set("gl", isCA ? "ca" : "us");
  url.searchParams.set("google_domain", isCA ? "google.ca" : "google.com");
  url.searchParams.set("tbs", "qdr:w"); // Past 7 days only
  url.searchParams.set("num", "10");
  url.searchParams.set("api_key", apiKey);

  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.status === 429 || !res.ok) return null;
    const data = await res.json();
    const results = Array.isArray(data?.organic_results) ? data.organic_results : [];
    return results
      .map((r: Record<string, unknown>) => ({
        title: String(r.title ?? "").trim(),
        link: String(r.link ?? "").trim(),
        snippet: String(r.snippet ?? "").trim(),
      }))
      .filter((r: OrganicSnippet) => Boolean(r.title && r.link));
  } catch {
    return null;
  }
}

async function querySerperSocial(
  query: string,
  region: Region
): Promise<OrganicSnippet[] | null> {
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: query,
        gl: region === "CA" ? "ca" : "us",
        tbs: "qdr:w", // Past 7 days
        num: 10,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (res.status === 429 || !res.ok) return null;
    const data = await res.json();
    const results = Array.isArray(data?.organic) ? data.organic : [];
    return results
      .map((r: Record<string, unknown>) => ({
        title: String(r.title ?? "").trim(),
        link: String(r.link ?? "").trim(),
        snippet: String(r.snippet ?? "").trim(),
      }))
      .filter((r: OrganicSnippet) => Boolean(r.title && r.link));
  } catch {
    return null;
  }
}

/**
 * On-Demand Social Media Code Search Provider:
 * - Never scrapes Reddit/X/TikTok directly.
 * - Uses SerpApi Google Search (or Serper.dev fallback) filtered to past 7 days (tbs=qdr:w).
 * - Cached for 12 hours to protect free API credits.
 * - Pipes snippets through the shared two-stage regex + free LLM extractor.
 */
export async function searchSocialCodes(params: {
  store: string;
  region: Region;
}): Promise<SocialSearchResponse> {
  const cleanStore = params.store.trim();
  const cacheKey = `social:${params.region}:${cleanStore.toLowerCase()}`;

  // 1. Check 12-hour cache
  const cached = await getCachedProductSearch(cacheKey);
  if (cached) {
    try {
      const codes = JSON.parse(cached.resultsJson) as SocialCodeResult[];
      return {
        store: cleanStore,
        region: params.region,
        provider: cached.provider === "demo" ? "unconfigured" : cached.provider,
        cached: true,
        codes,
      };
    } catch {
      // ignore corrupted cache
    }
  }

  const hasSerpApi = Boolean(process.env.SERPAPI_KEY?.trim());
  const hasSerper = Boolean(process.env.SERPER_API_KEY?.trim());
  if (!hasSerpApi && !hasSerper) {
    return {
      store: cleanStore,
      region: params.region,
      provider: "unconfigured",
      cached: false,
      codes: [],
      message:
        "Add SERPAPI_KEY or SERPER_API_KEY in your environment for automatic 7-day social extraction, or use the free 1-tap Reddit / X / TikTok links below.",
    };
  }

  const query = `site:reddit.com OR site:x.com OR site:tiktok.com "${cleanStore}" ("promo code" OR "coupon code" OR "discount code")`;

  let snippets: OrganicSnippet[] | null = await querySerpApiSocial(query, params.region);
  let provider: "serpapi" | "serper" = "serpapi";

  if (!snippets) {
    snippets = await querySerperSocial(query, params.region);
    provider = "serper";
  }

  if (!snippets || snippets.length === 0) {
    await setCachedProductSearch({
      queryKey: cacheKey,
      region: params.region,
      provider,
      resultsJson: JSON.stringify([]),
      ttlHours: 12,
    });
    return {
      store: cleanStore,
      region: params.region,
      provider,
      cached: false,
      codes: [],
      message: `No social promo codes found in the past 7 days for "${cleanStore}".`,
    };
  }

  const rawItems: RawFeedItem[] = snippets.map((s, idx) => ({
    sourceGuid: `social:${cleanStore}:${idx}:${s.link}`,
    sourceName: "social",
    sourceUrl: s.link,
    title: s.title,
    body: s.snippet,
    regionHint: params.region,
    storeNameHint: cleanStore,
  }));

  const extracted: ExtractedOffer[] = await extractOffersFromFeedItems(rawItems);
  const seenCodes = new Set<string>();
  const codes: SocialCodeResult[] = [];

  for (const offer of extracted) {
    if (offer.offer_type !== "code" || !offer.code) continue;
    const norm = offer.code.toUpperCase();
    if (seenCodes.has(norm)) continue;
    seenCodes.add(norm);

    codes.push({
      code: norm,
      title: offer.title,
      discountType: offer.discount_type,
      discountValue: offer.discount_value,
      minSpend: offer.min_spend,
      endDate: offer.end_date,
      terms: offer.terms,
      sourceUrl: offer.source_url ?? null,
      platform: detectPlatform(offer.source_url),
      label: "Social Find · Unverified",
    });
  }

  await setCachedProductSearch({
    queryKey: cacheKey,
    region: params.region,
    provider,
    resultsJson: JSON.stringify(codes),
    ttlHours: 12,
  });

  return {
    store: cleanStore,
    region: params.region,
    provider,
    cached: false,
    codes,
    message:
      codes.length === 0
        ? `Scanned ${snippets.length} recent posts — no explicit promo codes extracted.`
        : undefined,
  };
}
