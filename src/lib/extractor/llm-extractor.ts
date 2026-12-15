import type { DiscountType, ExtractedOffer, RawFeedItem } from "../types";
import { normalizeRegion, slugifyCategory } from "../utils";
import { extractWithRegex } from "./regex-extractor";
import { fetchOgImage } from "./og-image";

interface LlmExtractedItem {
  index?: number;
  store_name?: string;
  store_domain?: string;
  region?: string;
  category?: string;
  offer_type?: string;
  code?: string | null;
  title?: string;
  discount_type?: string;
  discount_value?: number | null;
  max_discount?: number | null;
  min_spend?: number | null;
  end_date?: string | null;
  terms?: string | null;
}

const SYSTEM_PROMPT = `You extract verified shopping coupon codes and deals from raw posts or video descriptions.
Return ONLY a valid JSON object with an "items" array. Each element must have:
{
  "index": number,
  "store_name": string,
  "store_domain": string (bare domain like "bestbuy.ca"),
  "region": "CA" | "US" | "Global",
  "category": "electronics" | "household-home" | "groceries" | "food-delivery" | "fashion" | "health-beauty" | "travel" | "automotive" | "software",
  "offer_type": "code" | "deal",
  "code": string or null (uppercase promo code if offer_type is "code"),
  "title": string (concise 1-line offer summary, max 90 chars),
  "discount_type": "percent" | "fixed" | "free_ship" | "bogo",
  "discount_value": number or null,
  "max_discount": number or null,
  "min_spend": number or null,
  "end_date": ISO-8601 date string or null,
  "terms": string or null
}
Skip items that are not real shopping offers.`;

function sanitizeDiscountType(raw?: string): DiscountType {
  const v = (raw ?? "").toLowerCase();
  if (v === "fixed" || v === "flat") return "fixed";
  if (v === "free_ship" || v === "free_shipping") return "free_ship";
  if (v === "bogo") return "bogo";
  return "percent";
}

async function callLlmBatch(batch: RawFeedItem[]): Promise<ExtractedOffer[] | null> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = (process.env.LLM_BASE_URL?.trim() || "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL?.trim() || "llama-3.1-8b-instant";

  if (!apiKey) return null;

  const userPayload = batch.map((item, index) => ({
    index,
    source: item.sourceName,
    region_hint: item.regionHint ?? "Global",
    title: item.title.slice(0, 160),
    body: item.body.slice(0, 600),
    url: item.sourceUrl,
  }));

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(userPayload) },
        ],
      }),
      signal: AbortSignal.timeout(18_000),
    });

    // Graceful fallback on rate-limit (429) or any upstream error
    if (res.status === 429 || !res.ok) {
      return null;
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;

    const parsed = JSON.parse(content) as { items?: LlmExtractedItem[] };
    const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];

    const results: ExtractedOffer[] = [];
    for (const entry of rawItems) {
      const origin = typeof entry.index === "number" ? batch[entry.index] : undefined;
      if (!origin || !entry.store_name || !entry.title) continue;

      const offerType = entry.offer_type === "code" && entry.code ? "code" : "deal";
      const code =
        offerType === "code" && entry.code
          ? entry.code.trim().toUpperCase()
          : `DEAL-${origin.sourceGuid.slice(-8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;

      const domain = (
        entry.store_domain ?? `${entry.store_name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`
      )
        .toLowerCase()
        .replace(/^www\./, "");

      results.push({
        sourceGuid: origin.sourceGuid,
        store_name: entry.store_name.trim(),
        store_domain: domain,
        region: normalizeRegion(entry.region ?? origin.regionHint),
        category: slugifyCategory(entry.category ?? origin.categoryHint ?? "electronics"),
        offer_type: offerType,
        code,
        title: entry.title.trim().slice(0, 120),
        discount_type: sanitizeDiscountType(entry.discount_type),
        discount_value: typeof entry.discount_value === "number" ? entry.discount_value : null,
        max_discount: typeof entry.max_discount === "number" ? entry.max_discount : null,
        min_spend: typeof entry.min_spend === "number" ? entry.min_spend : null,
        end_date: entry.end_date ?? null,
        terms: entry.terms ?? null,
        url: origin.productUrlHint ?? origin.sourceUrl ?? `https://${domain}`,
        product_name: origin.productNameHint ?? null,
        product_url: origin.productUrlHint ?? null,
        product_image_url: origin.productImageUrlHint ?? null,
        source_name: origin.sourceName,
        source_url: origin.sourceUrl,
        status: "active",
      });
    }

    return results;
  } catch {
    return null;
  }
}

/**
 * Fast regex-first two-stage extractor:
 * 1. Runs Stage-1 regex on ALL items first so 250+ daily items never exhaust free LLM limits.
 * 2. Sends ONLY ambiguous items (capped at 16/sync) to the OpenAI-compatible free LLM endpoint.
 * 3. Automatically falls back gracefully if LLM_API_KEY is unset or returns HTTP 429.
 */
export async function extractOffersFromFeedItems(
  items: RawFeedItem[]
): Promise<ExtractedOffer[]> {
  if (items.length === 0) return [];

  const output: ExtractedOffer[] = [];
  const ambiguous: RawFeedItem[] = [];

  for (const item of items) {
    const parsed = extractWithRegex(item);
    if (parsed && (parsed.offer_type === "code" || parsed.discount_value !== null)) {
      output.push(parsed);
    } else if (ambiguous.length < 16) {
      ambiguous.push(item);
    }
  }

  const hasLlmKey = Boolean(process.env.LLM_API_KEY?.trim());
  const BATCH_SIZE = 8;

  if (hasLlmKey && ambiguous.length > 0) {
    for (let i = 0; i < ambiguous.length; i += BATCH_SIZE) {
      const batch = ambiguous.slice(i, i + BATCH_SIZE);
      const extracted = await callLlmBatch(batch);
      if (extracted && extracted.length > 0) {
        output.push(...extracted);
      } else {
        for (const item of batch) {
          const parsed = extractWithRegex(item);
          if (parsed) output.push(parsed);
        }
      }
    }
  } else {
    for (const item of ambiguous) {
      const parsed = extractWithRegex(item);
      if (parsed) output.push(parsed);
    }
  }

  // Open Graph fallback (og:image) for deals with product_url but no image (2.5s timeout, max 100KB)
  const needsOg = output.filter((o) => o.product_url && !o.product_image_url).slice(0, 10);
  if (needsOg.length > 0) {
    await Promise.allSettled(
      needsOg.map(async (offer) => {
        if (!offer.product_url) return;
        const og = await fetchOgImage(offer.product_url);
        if (og) offer.product_image_url = og;
      })
    );
  }

  return output;
}
