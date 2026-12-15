import type { DiscountType, ExtractedOffer, RawFeedItem, Region } from "../types";
import { extractRootDomain, normalizeRegion, slugifyCategory } from "../utils";

const CODE_STOPWORDS = new Set([
  "CODE",
  "PROMO",
  "COUPON",
  "DISCOUNT",
  "DEAL",
  "SALE",
  "FREE",
  "SAVE",
  "OFFER",
  "LINK",
  "HERE",
  "HTTP",
  "HTTPS",
  "ONLY",
  "WITH",
  "FROM",
  "YOUR",
  "THIS",
  "THAT",
  "MORE",
  "ONLINE",
  "CHECKOUT",
  "TODAY",
  "EXPIRED",
  "VALID",
]);

const KNOWN_STORES: Array<{ pattern: RegExp; name: string; domain: string; region?: Region }> = [
  { pattern: /\bbest\s*buy\s*(?:ca|canada)\b|bestbuy\.ca/i, name: "Best Buy Canada", domain: "bestbuy.ca", region: "CA" },
  { pattern: /\bbest\s*buy\b|bestbuy\.com/i, name: "Best Buy US", domain: "bestbuy.com", region: "US" },
  { pattern: /\bcanadian\s*tire\b|canadiantire\.ca/i, name: "Canadian Tire", domain: "canadiantire.ca", region: "CA" },
  { pattern: /\bamazon\.ca\b/i, name: "Amazon.ca", domain: "amazon.ca", region: "CA" },
  { pattern: /\bamazon\b/i, name: "Amazon", domain: "amazon.com", region: "US" },
  { pattern: /\bwalmart\.ca\b/i, name: "Walmart Canada", domain: "walmart.ca", region: "CA" },
  { pattern: /\bwalmart\b/i, name: "Walmart", domain: "walmart.com", region: "US" },
  { pattern: /\bhome\s*depot\b/i, name: "Home Depot", domain: "homedepot.com", region: "US" },
  { pattern: /\buber\s*eats\b/i, name: "Uber Eats", domain: "ubereats.com", region: "Global" },
  { pattern: /\binstacart\b/i, name: "Instacart", domain: "instacart.com", region: "US" },
  { pattern: /\blululemon\b/i, name: "Lululemon", domain: "lululemon.com", region: "Global" },
  { pattern: /\bnike\b/i, name: "Nike", domain: "nike.com", region: "US" },
  { pattern: /\bsephora\b/i, name: "Sephora", domain: "sephora.com", region: "Global" },
  { pattern: /\bshoppers\s*drug\s*mart\b|shoppersdrugmart\.ca/i, name: "Shoppers Drug Mart", domain: "shoppersdrugmart.ca", region: "CA" },
  { pattern: /\bexpedia\b/i, name: "Expedia", domain: "expedia.com", region: "Global" },
  { pattern: /\bair\s*canada\b/i, name: "Air Canada", domain: "aircanada.com", region: "CA" },
  { pattern: /\bautozone\b/i, name: "AutoZone", domain: "autozone.com", region: "US" },
  { pattern: /\bnotion\b/i, name: "Notion", domain: "notion.so", region: "Global" },
  { pattern: /\bnordvpn\b/i, name: "NordVPN", domain: "nordvpn.com", region: "Global" },
  { pattern: /\btarget\b/i, name: "Target", domain: "target.com", region: "US" },
  { pattern: /\bcostco\b/i, name: "Costco", domain: "costco.ca", region: "CA" },
  { pattern: /\badidas\b/i, name: "Adidas", domain: "adidas.com", region: "Global" },
  { pattern: /\bdoordash\b/i, name: "DoorDash", domain: "doordash.com", region: "Global" },
  { pattern: /\bnewegg\b/i, name: "Newegg", domain: "newegg.com", region: "US" },
  { pattern: /\bdell\b/i, name: "Dell", domain: "dell.com", region: "Global" },
  { pattern: /\blenovo\b/i, name: "Lenovo", domain: "lenovo.com", region: "Global" },
];

export function extractPromoCode(text: string): string | null {
  const patterns = [
    /(?:use\s+)?(?:promo|coupon|discount|voucher)?\s*code\s*(?:is\s*)?[:#-]?\s*["'`]?([A-Z0-9][A-Z0-9-]{3,19})["'`]?/i,
    /\bwith\s+code\s+["'`]?([A-Z0-9][A-Z0-9-]{3,19})["'`]?/i,
    /\benter\s+["'`]?([A-Z0-9][A-Z0-9-]{3,19})["'`]?\s+at\s+checkout/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const candidate = match[1].toUpperCase().replace(/[^A-Z0-9-]/g, "");
      if (
        candidate.length >= 4 &&
        candidate.length <= 20 &&
        !CODE_STOPWORDS.has(candidate) &&
        (/[0-9]/.test(candidate) || candidate.length >= 6)
      ) {
        return candidate;
      }
    }
  }
  return null;
}

export function extractDiscount(text: string): {
  discountType: DiscountType;
  discountValue: number | null;
  maxDiscount: number | null;
} {
  const maxMatch = text.match(/(?:up\s+to|max(?:imum)?(?:\s+discount|\s+savings)?)\s*\$\s*(\d+(?:\.\d+)?)/i);
  const maxDiscount = maxMatch ? Number.parseFloat(maxMatch[1]) : null;

  if (/\bfree\s+(?:shipping|delivery)\b/i.test(text) && !/\d+\s*%\s*off/i.test(text)) {
    return { discountType: "free_ship", discountValue: null, maxDiscount };
  }

  if (/\b(?:bogo|buy\s+(?:1|one)\s+get\s+(?:1|one))\b/i.test(text)) {
    return { discountType: "bogo", discountValue: 50, maxDiscount };
  }

  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:off|discount|savings)?/i);
  if (pctMatch) {
    const val = Number.parseFloat(pctMatch[1]);
    if (val > 0 && val <= 95) {
      return { discountType: "percent", discountValue: val, maxDiscount };
    }
  }

  const fixedMatch = text.match(/\$\s*(\d+(?:\.\d+)?)\s*(?:off|discount|credit)/i);
  if (fixedMatch) {
    const val = Number.parseFloat(fixedMatch[1]);
    if (val > 0 && val <= 5000) {
      return { discountType: "fixed", discountValue: val, maxDiscount: maxDiscount ?? val };
    }
  }

  return { discountType: "percent", discountValue: 10, maxDiscount };
}

export function extractMinSpend(text: string): number | null {
  const match = text.match(
    /(?:min(?:imum)?\.?\s*(?:spend|order|purchase)?|orders?\s+(?:of|over|above)?|on\s+\$?|spend\s+\$?)\s*\$?\s*(\d+(?:\.\d+)?)\+?/i
  );
  if (!match?.[1]) return null;
  const val = Number.parseFloat(match[1]);
  return Number.isNaN(val) || val <= 0 || val > 20000 ? null : val;
}

export function extractExpiryDate(text: string): string | null {
  const patterns = [
    /(?:expires?|ends?|valid\s+(?:thru|through|until))\s*(?:on\s*)?([A-Z][a-z]{2,8}\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?)/i,
    /(?:expires?|ends?|valid\s+(?:thru|through|until))\s*(?:on\s*)?(\d{4}-\d{2}-\d{2})/i,
    /(?:expires?|ends?|valid\s+(?:thru|through|until))\s*(?:on\s*)?(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const cleaned = match[1].replace(/(st|nd|rd|th)/gi, "");
      const yearHint = /\d{4}/.test(cleaned) ? cleaned : `${cleaned}, ${new Date().getFullYear()}`;
      const parsed = new Date(yearHint);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
  }
  return null;
}

function inferStore(item: RawFeedItem): { name: string; domain: string; region?: Region } {
  if (item.storeNameHint && item.storeDomainHint) {
    return { name: item.storeNameHint, domain: item.storeDomainHint };
  }

  const combined = `${item.title} ${item.body}`;
  for (const known of KNOWN_STORES) {
    if (known.pattern.test(combined)) {
      return { name: known.name, domain: known.domain, region: known.region };
    }
  }

  // RFD pattern: "[Store Name] Deal title..."
  const bracketMatch = item.title.match(/^\[([^\]]{2,40})\]/);
  if (bracketMatch?.[1]) {
    const storeName = bracketMatch[1].trim();
    const slug = storeName.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const tld = item.regionHint === "CA" ? "ca" : "com";
    return { name: storeName, domain: `${slug}.${tld}` };
  }

  const domainFromUrl = item.sourceUrl ? extractRootDomain(item.sourceUrl) : null;
  if (
    domainFromUrl &&
    !domainFromUrl.includes("redflagdeals") &&
    !domainFromUrl.includes("dealnews") &&
    !domainFromUrl.includes("youtube") &&
    !domainFromUrl.includes("youtu.be")
  ) {
    const pretty = domainFromUrl.split(".")[0];
    return {
      name: pretty.charAt(0).toUpperCase() + pretty.slice(1),
      domain: domainFromUrl,
    };
  }

  return {
    name: item.storeNameHint ?? "Featured Store",
    domain: item.storeDomainHint ?? "deals.codecheck.app",
  };
}

function inferCategory(text: string, hint?: string): string {
  if (hint) return slugifyCategory(hint);
  const t = text.toLowerCase();
  if (/best\s*buy|newegg|canada\s*computers|memory\s*express|dell|lenovo|laptop|monitor|headphone|tv|ssd|gpu|phone|apple|samsung|anker|tech|gaming|console/.test(t))
    return "electronics";
  if (/vpn|software|saas|cloud|notion|adobe|microsoft|app\s+subscription/.test(t))
    return "software";
  if (/hotel|flight|airline|travel|expedia|vacation|rental\s+car/.test(t))
    return "travel";
  if (/tire|brake|wiper|auto|car\s+part|motor\s+oil/.test(t))
    return "automotive";
  if (/skincare|beauty|makeup|fragrance|shampoo|vitamin|sephora|drug\s+mart/.test(t))
    return "health-beauty";
  if (/uber\s*eats|doordash|skipthedishes|domino|pizza\s*pizza|popeyes|harvey|a&w|subway|kfc|hellofresh|goodfood|chefs\s*plate|meal\s*kit|fast\s*food|takeout|restaurant/.test(t))
    return "food-delivery";
  if (/grocery|groceries|supermarket|instacart|coffee|pantry|costco|no\s*frills|freshco|loblaws/.test(t))
    return "groceries";
  if (/shoe|sneaker|hoodie|jacket|apparel|fashion|nike|adidas|lululemon/.test(t))
    return "fashion";
  return "household-home";
}

/**
 * Stage 1 Fast Regex Pre-Parser: extracts structured coupon offers without any LLM call.
 */
export function extractWithRegex(item: RawFeedItem): ExtractedOffer | null {
  const combined = `${item.title}\n${item.body}`;
  const code = extractPromoCode(combined);

  // Only keep items that actually have a promo code or explicit discount mention
  const hasDiscountSignal = /\d+\s*%\s*off|\$\d+\s*off|free\s+ship|bogo|promo\s+code|coupon/i.test(combined);
  if (!code && !hasDiscountSignal) return null;

  const store = inferStore(item);
  const { discountType, discountValue, maxDiscount } = extractDiscount(combined);
  const minSpend = extractMinSpend(combined);
  const endDate = extractExpiryDate(combined);

  const cleanTitle = item.title
    .replace(/^\[[^\]]+\]\s*/, "")
    .trim()
    .slice(0, 120);

  return {
    sourceGuid: item.sourceGuid,
    store_name: store.name,
    store_domain: store.domain.toLowerCase(),
    region: normalizeRegion(item.regionHint ?? store.region ?? "Global"),
    category: inferCategory(combined, item.categoryHint),
    offer_type: code ? "code" : "deal",
    code: code ?? `DEAL-${item.sourceGuid.slice(-8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`,
    title: cleanTitle || item.title.slice(0, 120),
    discount_type: discountType,
    discount_value: discountValue,
    max_discount: maxDiscount,
    min_spend: minSpend,
    is_sitewide: /sitewide|storewide|everything/i.test(combined),
    new_users_only: /new\s+(?:user|customer|member)|first\s+order/i.test(combined),
    is_app_exclusive: /app[\s-]*only|in[\s-]*app|app[\s-]*exclusive|account[\s-]*targeted|select\s+accounts|uber\s*eats|doordash|skipthedishes/i.test(combined),
    end_date: endDate,
    terms: item.body.trim().slice(0, 320) || null,
    url: item.productUrlHint ?? item.sourceUrl ?? `https://${store.domain}`,
    product_name: item.productNameHint ?? null,
    product_url: item.productUrlHint ?? null,
    product_image_url: item.productImageUrlHint ?? null,
    source_name: item.sourceName,
    source_url: item.sourceUrl,
    status: "active",
  };
}
