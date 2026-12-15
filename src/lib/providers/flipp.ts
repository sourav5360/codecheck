import type { FlyerItemDTO, FlyerResponse, FlyerSummaryDTO } from "../types";
import { getCachedFlyer, setCachedFlyer } from "../db/repository";

const PRIMARY_BASE = "https://dam.flippenterprise.net/api/flipp";
const FALLBACK_BASE = "https://backflipp.wishabi.com/flipp";
const TIMEOUT_MS = 10_000;
const MAX_RETRIES = 2;

export function normalizePostalCode(raw?: string | null): {
  postalCode: string;
  locale: "en-ca" | "en-us";
} {
  const clean = (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(clean)) {
    return { postalCode: clean, locale: "en-ca" };
  }
  if (/^\d{5}$/.test(clean)) {
    return { postalCode: clean, locale: "en-us" };
  }
  // Default Canadian postal code (Toronto)
  return { postalCode: "M5V3A8", locale: "en-ca" };
}

function generateSid(): string {
  let sid = "";
  for (let i = 0; i < 16; i++) {
    sid += Math.floor(Math.random() * 10).toString();
  }
  return sid;
}

async function fetchJsonWithRetry(url: string): Promise<unknown | null> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; CodeCheckPWA/1.0)",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });

      if (res.ok) {
        return await res.json();
      }

      if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }

      return null;
    } catch {
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      return null;
    }
  }
  return null;
}

async function fetchFlippEndpoint(
  path: string,
  params: Record<string, string>
): Promise<unknown | null> {
  const sid = generateSid();
  const bases = [PRIMARY_BASE, FALLBACK_BASE];

  for (const base of bases) {
    const url = new URL(`${base}${path}`);
    url.searchParams.set("sid", sid);
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
    const json = await fetchJsonWithRetry(url.toString());
    if (json) return json;
  }

  return null;
}

function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const val = Number.parseFloat(cleaned);
    if (!Number.isNaN(val) && val > 0) return val;
  }
  return null;
}

interface RawFlippItem {
  id?: string | number;
  flyer_item_id?: string | number;
  name?: string;
  merchant?: string;
  merchant_name?: string;
  merchant_logo?: string;
  current_price?: number | string | null;
  original_price?: number | string | null;
  pre_price_text?: string | null;
  sale_story?: string | null;
  clean_image_url?: string | null;
  clipping_image_url?: string | null;
  image_url?: string | null;
  valid_from?: string | null;
  valid_to?: string | null;
  category?: string | null;
}

function normalizeFlippItem(raw: RawFlippItem, idx: number): FlyerItemDTO | null {
  const name = (raw.name ?? "").trim();
  const currentPrice = parsePrice(raw.current_price);
  const prePriceText = raw.pre_price_text?.trim() || null;
  const saleStory = raw.sale_story?.trim() || null;

  // Drop unpriced banner/header records
  if (!name || (currentPrice === null && !prePriceText && !saleStory)) {
    return null;
  }

  const originalPrice = parsePrice(raw.original_price);
  return {
    id: String(raw.flyer_item_id ?? raw.id ?? `flipp_${idx}`),
    name,
    merchant: (raw.merchant_name ?? raw.merchant ?? "Local Store").trim(),
    merchantLogoUrl: raw.merchant_logo ?? null,
    currentPrice,
    originalPrice:
      originalPrice && currentPrice && originalPrice > currentPrice
        ? originalPrice
        : null,
    prePriceText,
    saleStory,
    imageUrl: raw.clean_image_url ?? raw.clipping_image_url ?? raw.image_url ?? null,
    validFrom: raw.valid_from ?? null,
    validTo: raw.valid_to ?? null,
    category: raw.category ?? null,
  };
}

function mapCategoryToFlippQuery(category?: string | null): string {
  const c = (category ?? "").toLowerCase();
  if (c === "groceries" || c === "groceries-food") return "grocery";
  if (c === "food-delivery") return "pizza";
  if (c === "electronics") return "electronics";
  if (c === "household-home" || c === "household") return "household";
  if (c === "health-beauty" || c === "pharmacy") return "pharmacy";
  return "";
}

/**
 * Lists active local weekly flyers and their priced items (cached 12 hours).
 */
export async function fetchLocalFlyers(options: {
  postalCode?: string | null;
  category?: string | null;
  merchant?: string | null;
}): Promise<FlyerResponse> {
  const { postalCode, locale } = normalizePostalCode(options.postalCode);
  const cat = (options.category ?? "all").toLowerCase().trim();
  const merch = (options.merchant ?? "").toLowerCase().trim();
  const cacheKey = `flyers:${cat}:${merch}`;

  const cachedJson = await getCachedFlyer(postalCode, cacheKey);
  if (cachedJson) {
    try {
      const parsed = JSON.parse(cachedJson) as {
        flyers: FlyerSummaryDTO[];
        items: FlyerItemDTO[];
      };
      return {
        postalCode,
        locale,
        cached: true,
        flyers: parsed.flyers,
        items: parsed.items,
      };
    } catch {
      // ignore corrupted cache
    }
  }

  const data = (await fetchFlippEndpoint("/data", {
    locale,
    postal_code: postalCode,
  })) as { flyers?: Array<Record<string, unknown>> } | null;

  const rawFlyers = Array.isArray(data?.flyers) ? data.flyers : [];
  const flyers: FlyerSummaryDTO[] = rawFlyers
    .map((f, idx) => ({
      id: String(f.id ?? idx),
      merchant: String(f.merchant ?? f.merchant_name ?? "Store"),
      title: String(f.name ?? f.title ?? "Weekly Flyer"),
      category: Array.isArray(f.categories)
        ? String(f.categories[0] ?? "")
        : typeof f.category === "string"
          ? f.category
          : null,
      thumbnailUrl:
        typeof f.thumbnail_url === "string" ? f.thumbnail_url : null,
      validFrom: typeof f.valid_from === "string" ? f.valid_from : null,
      validTo: typeof f.valid_to === "string" ? f.valid_to : null,
    }))
    .filter((f) => {
      if (merch && !f.merchant.toLowerCase().includes(merch)) return false;
      if (cat && cat !== "all") {
        const mapped = mapCategoryToFlippQuery(cat);
        if (mapped && f.category && !f.category.toLowerCase().includes(mapped)) {
          return false;
        }
      }
      return true;
    })
    .slice(0, 24);

  // Pull representative priced items for the selected category/merchant using Flipp item search
  const itemQuery =
    merch ||
    mapCategoryToFlippQuery(cat) ||
    "sale";

  const itemsData = (await fetchFlippEndpoint("/items/search", {
    locale,
    postal_code: postalCode,
    q: itemQuery,
  })) as { items?: RawFlippItem[] } | null;

  const rawItems = Array.isArray(itemsData?.items) ? itemsData.items : [];
  const items = rawItems
    .map(normalizeFlippItem)
    .filter((x): x is FlyerItemDTO => x !== null)
    .filter((item) => !merch || item.merchant.toLowerCase().includes(merch))
    .slice(0, 36);

  await setCachedFlyer({
    postalCode,
    cacheKey,
    resultsJson: JSON.stringify({ flyers, items }),
    ttlHours: 12,
  });

  return {
    postalCode,
    locale,
    cached: false,
    flyers,
    items,
  };
}

/**
 * Searches all active local weekly flyers for a specific product (cached 6 hours).
 */
export async function searchLocalFlyers(options: {
  postalCode?: string | null;
  query: string;
}): Promise<FlyerResponse> {
  const { postalCode, locale } = normalizePostalCode(options.postalCode);
  const q = options.query.trim();
  const cacheKey = `search:${q.toLowerCase()}`;

  const cachedJson = await getCachedFlyer(postalCode, cacheKey);
  if (cachedJson) {
    try {
      const items = JSON.parse(cachedJson) as FlyerItemDTO[];
      return { postalCode, locale, cached: true, items };
    } catch {
      // ignore corrupted cache
    }
  }

  const data = (await fetchFlippEndpoint("/items/search", {
    locale,
    postal_code: postalCode,
    q,
  })) as { items?: RawFlippItem[] } | null;

  const rawItems = Array.isArray(data?.items) ? data.items : [];
  const items = rawItems
    .map(normalizeFlippItem)
    .filter((x): x is FlyerItemDTO => x !== null)
    .sort((a, b) => {
      const ap = a.currentPrice ?? Number.MAX_SAFE_INTEGER;
      const bp = b.currentPrice ?? Number.MAX_SAFE_INTEGER;
      return ap - bp;
    })
    .slice(0, 30);

  await setCachedFlyer({
    postalCode,
    cacheKey,
    resultsJson: JSON.stringify(items),
    ttlHours: 6,
  });

  return {
    postalCode,
    locale,
    cached: false,
    items,
  };
}
