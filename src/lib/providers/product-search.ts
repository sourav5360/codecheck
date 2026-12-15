import type {
  AmazonProductResult,
  CouponDTO,
  ProductComparisonItem,
  ProductSearchResponse,
  Region,
} from "../types";
import {
  computeCartSavings,
  extractRootDomain,
  formatDiscountBadge,
} from "../utils";
import {
  getCachedProductSearch,
  listCoupons,
  refreshStoreFromDiscountDb,
  setCachedProductSearch,
} from "../db/repository";

interface RawShoppingListing {
  title: string;
  merchantName: string;
  merchantDomain: string;
  price: number;
  originalPrice: number | null;
  currency: string;
  productUrl: string;
  thumbnailUrl: string | null;
  rating: number | null;
  reviewsCount: number | null;
  onSale: boolean;
}

const MERCHANT_DOMAIN_MAP: Array<{ pattern: RegExp; domain: string }> = [
  { pattern: /best\s*buy\s*canada|bestbuy\.ca/i, domain: "bestbuy.ca" },
  { pattern: /best\s*buy/i, domain: "bestbuy.com" },
  { pattern: /amazon\.ca/i, domain: "amazon.ca" },
  { pattern: /amazon/i, domain: "amazon.com" },
  { pattern: /canadian\s*tire/i, domain: "canadiantire.ca" },
  { pattern: /walmart\.ca|walmart\s*canada/i, domain: "walmart.ca" },
  { pattern: /walmart/i, domain: "walmart.com" },
  { pattern: /home\s*depot/i, domain: "homedepot.com" },
  { pattern: /sephora/i, domain: "sephora.com" },
  { pattern: /shoppers\s*drug\s*mart/i, domain: "shoppersdrugmart.ca" },
  { pattern: /nike/i, domain: "nike.com" },
  { pattern: /lululemon/i, domain: "lululemon.com" },
  { pattern: /autozone/i, domain: "autozone.com" },
  { pattern: /canada\s*computers/i, domain: "canadacomputers.com" },
  { pattern: /newegg\.ca/i, domain: "newegg.ca" },
  { pattern: /newegg/i, domain: "newegg.com" },
  { pattern: /visions/i, domain: "visions.ca" },
];

function parseNumericPrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const parsed = Number.parseFloat(cleaned);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function resolveMerchantDomain(
  sourceName: string,
  productUrl: string,
  region: Region
): string {
  const fromUrl = extractRootDomain(productUrl);
  if (fromUrl && !fromUrl.includes("google.")) return fromUrl;

  for (const m of MERCHANT_DOMAIN_MAP) {
    if (m.pattern.test(sourceName)) {
      if (region === "CA" && m.domain === "bestbuy.com") return "bestbuy.ca";
      if (region === "CA" && m.domain === "amazon.com") return "amazon.ca";
      return m.domain;
    }
  }

  const slug = sourceName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `${slug || "store"}.${region === "CA" ? "ca" : "com"}`;
}

async function fetchFromSerpApi(
  query: string,
  region: Region,
  onSale: boolean
): Promise<RawShoppingListing[] | null> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) return null;

  const isCA = region === "CA";
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google_shopping");
  url.searchParams.set("q", query);
  url.searchParams.set("gl", isCA ? "ca" : "us");
  url.searchParams.set("google_domain", isCA ? "google.ca" : "google.com");
  url.searchParams.set("hl", "en");
  url.searchParams.set("sort_by", "1"); // Price: low to high
  if (onSale) {
    url.searchParams.set("tbs", "mr:1,sales:1");
    url.searchParams.set("on_sale", "true");
  }
  url.searchParams.set("api_key", apiKey);

  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.status === 429 || !res.ok) return null;
    const data = await res.json();
    const items = Array.isArray(data?.shopping_results) ? data.shopping_results : [];
    const listings: RawShoppingListing[] = [];

    for (const item of items.slice(0, 16)) {
      const price = parseNumericPrice(item.extracted_price ?? item.price);
      if (!price) continue;
      const originalPrice = parseNumericPrice(
        item.extracted_old_price ?? item.old_price
      );
      const merchantName = String(item.source ?? "Online Store").trim();
      const productUrl = String(item.product_link ?? item.link ?? "").trim();
      if (!productUrl) continue;

      const merchantDomain = resolveMerchantDomain(merchantName, productUrl, region);
      listings.push({
        title: String(item.title ?? query).trim(),
        merchantName,
        merchantDomain,
        price,
        originalPrice: originalPrice && originalPrice > price ? originalPrice : null,
        currency: isCA ? "CAD" : "USD",
        productUrl,
        thumbnailUrl: typeof item.thumbnail === "string" ? item.thumbnail : null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviewsCount: typeof item.reviews === "number" ? item.reviews : null,
        onSale: Boolean(originalPrice && originalPrice > price) || Boolean(item.tag?.match(/sale|off/i)),
      });
    }

    return listings;
  } catch {
    return null;
  }
}

async function fetchFromSerper(
  query: string,
  region: Region,
  onSale: boolean
): Promise<RawShoppingListing[] | null> {
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) return null;

  const isCA = region === "CA";
  try {
    const res = await fetch("https://google.serper.dev/shopping", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: onSale ? `${query} on sale` : query,
        gl: isCA ? "ca" : "us",
        hl: "en",
        num: 16,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (res.status === 429 || !res.ok) return null;
    const data = await res.json();
    const items = Array.isArray(data?.shopping) ? data.shopping : [];
    const listings: RawShoppingListing[] = [];

    for (const item of items) {
      const price = parseNumericPrice(item.price);
      if (!price) continue;
      const merchantName = String(item.source ?? "Online Store").trim();
      const productUrl = String(item.link ?? "").trim();
      if (!productUrl) continue;

      const merchantDomain = resolveMerchantDomain(merchantName, productUrl, region);
      listings.push({
        title: String(item.title ?? query).trim(),
        merchantName,
        merchantDomain,
        price,
        originalPrice: null,
        currency: isCA ? "CAD" : "USD",
        productUrl,
        thumbnailUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviewsCount: typeof item.ratingCount === "number" ? item.ratingCount : null,
        onSale: Boolean(onSale),
      });
    }

    return listings;
  } catch {
    return null;
  }
}

function buildDemoListings(
  query: string,
  region: Region,
  onSale: boolean
): RawShoppingListing[] {
  const isCA = region === "CA";
  const currency = isCA ? "CAD" : "USD";
  const cleanQ = query.trim();

  const caListings: RawShoppingListing[] = [
    {
      title: `${cleanQ} — Standard Edition`,
      merchantName: "Best Buy Canada",
      merchantDomain: "bestbuy.ca",
      price: 299.99,
      originalPrice: 349.99,
      currency,
      productUrl: `https://www.bestbuy.ca/en-ca/search?search=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=200&q=80",
      rating: 4.7,
      reviewsCount: 412,
      onSale: true,
    },
    {
      title: `${cleanQ} (Ships & Sold by Amazon.ca)`,
      merchantName: "Amazon.ca",
      merchantDomain: "amazon.ca",
      price: 289.0,
      originalPrice: 329.99,
      currency,
      productUrl: "https://www.amazon.ca/dp/B08T5QN2TR",
      thumbnailUrl: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=200&q=80",
      rating: 4.6,
      reviewsCount: 1280,
      onSale: true,
    },
    {
      title: `${cleanQ} — Everyday Value Bundle`,
      merchantName: "Canadian Tire",
      merchantDomain: "canadiantire.ca",
      price: 279.99,
      originalPrice: null,
      currency,
      productUrl: `https://www.canadiantire.ca/en/search-results.html?q=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1581147036324-c1c9bf85b4c2?auto=format&fit=crop&w=200&q=80",
      rating: 4.5,
      reviewsCount: 189,
      onSale: false,
    },
    {
      title: `${cleanQ} — Pro / Member Edition`,
      merchantName: "Shoppers Drug Mart",
      merchantDomain: "shoppersdrugmart.ca",
      price: 319.0,
      originalPrice: 359.0,
      currency,
      productUrl: `https://www.shoppersdrugmart.ca/en/search?q=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=200&q=80",
      rating: 4.8,
      reviewsCount: 94,
      onSale: true,
    },
  ];

  const usListings: RawShoppingListing[] = [
    {
      title: `${cleanQ} — Standard Edition`,
      merchantName: "Best Buy US",
      merchantDomain: "bestbuy.com",
      price: 249.99,
      originalPrice: 299.99,
      currency,
      productUrl: `https://www.bestbuy.com/site/searchpage.jsp?st=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=200&q=80",
      rating: 4.7,
      reviewsCount: 640,
      onSale: true,
    },
    {
      title: `${cleanQ} — Home & Tech Edition`,
      merchantName: "Home Depot",
      merchantDomain: "homedepot.com",
      price: 259.0,
      originalPrice: null,
      currency,
      productUrl: `https://www.homedepot.com/s/${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=200&q=80",
      rating: 4.5,
      reviewsCount: 215,
      onSale: false,
    },
    {
      title: `${cleanQ} — Sport / Member Pick`,
      merchantName: "Nike",
      merchantDomain: "nike.com",
      price: 229.0,
      originalPrice: 275.0,
      currency,
      productUrl: `https://www.nike.com/w?q=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=200&q=80",
      rating: 4.8,
      reviewsCount: 510,
      onSale: true,
    },
    {
      title: `${cleanQ} — Auto & Gear Edition`,
      merchantName: "AutoZone",
      merchantDomain: "autozone.com",
      price: 239.99,
      originalPrice: 269.99,
      currency,
      productUrl: `https://www.autozone.com/searchresult?searchText=${encodeURIComponent(cleanQ)}`,
      thumbnailUrl: "https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=200&q=80",
      rating: 4.4,
      reviewsCount: 130,
      onSale: true,
    },
  ];

  const base = isCA ? caListings : usListings;
  return onSale ? base.filter((l) => l.onSale) : base;
}

function findBestCouponForListing(
  coupons: CouponDTO[],
  listing: RawShoppingListing
): { coupon: CouponDTO; savings: number } | null {
  const domain = listing.merchantDomain.toLowerCase();
  const merchantLower = listing.merchantName.toLowerCase();

  const storeCoupons = coupons.filter(
    (c) =>
      c.offerType === "code" &&
      (c.store.domain.toLowerCase() === domain ||
        c.store.name.toLowerCase() === merchantLower ||
        merchantLower.includes(c.store.name.toLowerCase()))
  );

  let best: { coupon: CouponDTO; savings: number } | null = null;
  for (const coupon of storeCoupons) {
    const calc = computeCartSavings(coupon, listing.price);
    if (!calc.eligible) continue;
    if (
      !best ||
      calc.savings > best.savings ||
      (calc.savings === best.savings && coupon.successRate > best.coupon.successRate)
    ) {
      best = { coupon, savings: calc.savings };
    }
  }
  return best;
}

/**
 * Live All-Product Price Search & Coupon Matcher:
 * 1. Checks 6-hour product_search_cache first (0 API credits used on cache hit).
 * 2. Calls SerpApi Google Shopping -> automatic fallback to Serper.dev -> Demo mode if no keys set.
 * 3. Cross-matches every returned merchant against our coupons table (+ DiscountDB 6h cache).
 * 4. Computes estimatedNetPrice and sorts lowest first!
 */
export async function searchAndMatchProducts(params: {
  query: string;
  region: Region;
  onSale: boolean;
}): Promise<ProductSearchResponse> {
  const cleanQuery = params.query.trim();
  const queryKey = `${params.region}:${params.onSale ? "sale" : "all"}:${cleanQuery.toLowerCase()}`;

  // 1. Check 6-hour cache
  const cached = await getCachedProductSearch(queryKey);
  let rawListings: RawShoppingListing[] | null = null;
  let provider: "serpapi" | "serper" | "demo" = "demo";
  let isCacheHit = false;
  let cacheExpiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

  if (cached) {
    try {
      rawListings = JSON.parse(cached.resultsJson) as RawShoppingListing[];
      provider = cached.provider;
      isCacheHit = true;
      cacheExpiresAt = cached.expiresAt;
    } catch {
      rawListings = null;
    }
  }

  // 2. Fetch live if not cached
  if (!rawListings) {
    const serpApiResults = await fetchFromSerpApi(cleanQuery, params.region, params.onSale);
    if (serpApiResults && serpApiResults.length > 0) {
      rawListings = serpApiResults;
      provider = "serpapi";
    } else {
      const serperResults = await fetchFromSerper(cleanQuery, params.region, params.onSale);
      if (serperResults && serperResults.length > 0) {
        rawListings = serperResults;
        provider = "serper";
      } else {
        rawListings = buildDemoListings(cleanQuery, params.region, params.onSale);
        provider = "demo";
      }
    }

    cacheExpiresAt = await setCachedProductSearch({
      queryKey,
      region: params.region,
      provider,
      resultsJson: JSON.stringify(rawListings),
    });
  }

  // 3. Trigger on-demand DiscountDB cache warm for top unique merchant domains (non-blocking cap)
  const uniqueDomains = Array.from(
    new Set(rawListings.map((l) => l.merchantDomain))
  ).slice(0, 4);
  await Promise.allSettled(uniqueDomains.map((d) => refreshStoreFromDiscountDb(d)));

  // 4. Cross-match against active coupons & compute estimatedNetPrice
  const activeCoupons = await listCoupons({
    region: params.region,
    codesOnly: true,
    limit: 200,
  });

  const results: ProductComparisonItem[] = rawListings
    .map((listing, idx) => {
      const match = findBestCouponForListing(activeCoupons, listing);
      const savings = match?.savings ?? 0;
      const estimatedNetPrice = Math.max(
        0,
        Math.round((listing.price - savings) * 100) / 100
      );

      return {
        id: `prod_${idx}_${listing.merchantDomain}`,
        title: listing.title,
        merchantName: listing.merchantName,
        merchantDomain: listing.merchantDomain,
        price: listing.price,
        originalPrice: listing.originalPrice,
        currency: listing.currency,
        productUrl: listing.productUrl,
        thumbnailUrl: listing.thumbnailUrl,
        rating: listing.rating,
        reviewsCount: listing.reviewsCount,
        onSale: listing.onSale,
        bestCoupon: match
          ? {
              id: match.coupon.id,
              code: match.coupon.code,
              title: match.coupon.title,
              discountLabel: formatDiscountBadge(
                match.coupon.discountType,
                match.coupon.discountValue
              ),
              savings: match.savings,
              terms: match.coupon.terms,
              minSpend: match.coupon.minSpend,
              maxDiscount: match.coupon.maxDiscount,
              successRate: match.coupon.successRate,
            }
          : null,
        estimatedNetPrice,
      };
    })
    .sort((a, b) => a.estimatedNetPrice - b.estimatedNetPrice);

  return {
    query: cleanQuery,
    region: params.region,
    onSale: params.onSale,
    engine: "google_shopping",
    provider,
    cached: isCacheHit,
    cacheExpiresAt,
    results,
  };
}

async function fetchAmazonCaFromSerpApi(
  query: string
): Promise<AmazonProductResult[] | null> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) return null;

  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "amazon");
  url.searchParams.set("amazon_domain", "amazon.ca");
  url.searchParams.set("k", query);
  url.searchParams.set("api_key", apiKey);

  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.status === 429 || !res.ok) return null;
    const data = await res.json();
    const items = Array.isArray(data?.organic_results) ? data.organic_results : [];
    const results: AmazonProductResult[] = [];

    for (const item of items.slice(0, 20)) {
      const asin = String(item.asin ?? "").trim().toUpperCase();
      if (!asin) continue;
      const price = parseNumericPrice(
        item.extracted_price ?? item.price?.raw ?? item.price
      );
      const originalPrice = parseNumericPrice(
        item.extracted_old_price ??
          item.old_price ??
          item.price_upper ??
          item.original_price?.raw ??
          item.original_price
      );

      const badges: string[] = [];
      if (Array.isArray(item.badges)) {
        for (const b of item.badges) {
          if (typeof b === "string" && b.trim()) badges.push(b.trim());
          else if (b && typeof b.text === "string" && b.text.trim())
            badges.push(b.text.trim());
        }
      }
      if (typeof item.badge === "string" && item.badge.trim()) {
        badges.push(item.badge.trim());
      }
      if (item.is_prime && !badges.some((b) => /prime/i.test(b))) {
        badges.push("Prime");
      }

      let saveWithCoupon: string | null = null;
      if (typeof item.save_with_coupon === "string" && item.save_with_coupon.trim()) {
        saveWithCoupon = item.save_with_coupon.trim();
      } else if (
        item.save_with_coupon &&
        typeof item.save_with_coupon === "object"
      ) {
        const rawCoupon =
          item.save_with_coupon.raw ??
          item.save_with_coupon.text ??
          item.save_with_coupon.discount;
        if (typeof rawCoupon === "string" && rawCoupon.trim()) {
          saveWithCoupon = rawCoupon.trim();
        }
      } else if (typeof item.coupon === "string" && item.coupon.trim()) {
        saveWithCoupon = item.coupon.trim();
      }

      const productUrl =
        typeof item.link === "string" && item.link.startsWith("http")
          ? item.link
          : `https://www.amazon.ca/dp/${asin}`;

      const hasDeal =
        Boolean(saveWithCoupon) ||
        Boolean(originalPrice && price && originalPrice > price) ||
        badges.some((b) => /deal|save|off|coupon|limited/i.test(b));

      results.push({
        asin,
        title: String(item.title ?? query).trim(),
        productUrl,
        thumbnailUrl: typeof item.thumbnail === "string" ? item.thumbnail : null,
        price,
        originalPrice:
          originalPrice && price && originalPrice > price ? originalPrice : null,
        currency: "CAD",
        rating: typeof item.rating === "number" ? item.rating : null,
        reviewsCount: typeof item.reviews === "number" ? item.reviews : null,
        badges,
        saveWithCoupon,
        hasDeal,
        camelUrl: `https://ca.camelcamelcamel.com/product/${asin}`,
      });
    }

    return results;
  } catch {
    return null;
  }
}

function buildDemoAmazonCaResults(query: string): AmazonProductResult[] {
  const cleanQ = query.trim();
  return [
    {
      asin: "B09V3KXJPB",
      title: `${cleanQ} — Fast-Charge Pro Edition (Ships from Amazon.ca)`,
      productUrl: "https://www.amazon.ca/dp/B09V3KXJPB",
      thumbnailUrl:
        "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=200&q=80",
      price: 39.99,
      originalPrice: 69.99,
      currency: "CAD",
      rating: 4.7,
      reviewsCount: 3420,
      badges: ["Limited time deal", "Prime"],
      saveWithCoupon: "Save $10.00 with coupon",
      hasDeal: true,
      camelUrl: "https://ca.camelcamelcamel.com/product/B09V3KXJPB",
    },
    {
      asin: "B0C6KKQ7ZP",
      title: `${cleanQ} — Compact Multi-Port Value Pack`,
      productUrl: "https://www.amazon.ca/dp/B0C6KKQ7ZP",
      thumbnailUrl:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=200&q=80",
      price: 49.99,
      originalPrice: 59.99,
      currency: "CAD",
      rating: 4.6,
      reviewsCount: 1185,
      badges: ["Prime"],
      saveWithCoupon: "Save 20% with coupon",
      hasDeal: true,
      camelUrl: "https://ca.camelcamelcamel.com/product/B0C6KKQ7ZP",
    },
    {
      asin: "B089TQ82WT",
      title: `${cleanQ} — Everyday Essential Model (Amazon's Choice)`,
      productUrl: "https://www.amazon.ca/dp/B089TQ82WT",
      thumbnailUrl:
        "https://images.unsplash.com/photo-1581147036324-c1c9bf85b4c2?auto=format&fit=crop&w=200&q=80",
      price: 89.98,
      originalPrice: 139.99,
      currency: "CAD",
      rating: 4.8,
      reviewsCount: 4910,
      badges: ["Limited time deal", "Amazon's Choice"],
      saveWithCoupon: null,
      hasDeal: true,
      camelUrl: "https://ca.camelcamelcamel.com/product/B089TQ82WT",
    },
    {
      asin: "B07VGRJDFY",
      title: `${cleanQ} — Standard Retail Version`,
      productUrl: "https://www.amazon.ca/dp/B07VGRJDFY",
      thumbnailUrl:
        "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=200&q=80",
      price: 34.99,
      originalPrice: null,
      currency: "CAD",
      rating: 4.5,
      reviewsCount: 820,
      badges: ["Prime"],
      saveWithCoupon: null,
      hasDeal: false,
      camelUrl: "https://ca.camelcamelcamel.com/product/B07VGRJDFY",
    },
  ];
}

/**
 * Live On-Demand Amazon.ca + Clippable Coupon Search (SerpApi engine=amazon).
 * Cached for 6 hours in product_search_cache so repeated lookups cost 0 credits.
 */
export async function searchAmazonCaProducts(params: {
  query: string;
}): Promise<ProductSearchResponse> {
  const cleanQuery = params.query.trim();
  const queryKey = `amazon_ca:${cleanQuery.toLowerCase()}`;

  const cached = await getCachedProductSearch(queryKey);
  let amazonResults: AmazonProductResult[] | null = null;
  let provider: "serpapi" | "serper" | "demo" = "demo";
  let isCacheHit = false;
  let cacheExpiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

  if (cached) {
    try {
      amazonResults = JSON.parse(cached.resultsJson) as AmazonProductResult[];
      provider = cached.provider;
      isCacheHit = true;
      cacheExpiresAt = cached.expiresAt;
    } catch {
      amazonResults = null;
    }
  }

  if (!amazonResults) {
    const live = await fetchAmazonCaFromSerpApi(cleanQuery);
    if (live && live.length > 0) {
      amazonResults = live;
      provider = "serpapi";
    } else {
      amazonResults = buildDemoAmazonCaResults(cleanQuery);
      provider = "demo";
    }

    cacheExpiresAt = await setCachedProductSearch({
      queryKey,
      region: "CA",
      provider,
      resultsJson: JSON.stringify(amazonResults),
    });
  }

  return {
    query: cleanQuery,
    region: "CA",
    onSale: false,
    engine: "amazon",
    provider,
    cached: isCacheHit,
    cacheExpiresAt,
    results: [],
    amazonResults,
  };
}
