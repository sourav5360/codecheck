#!/usr/bin/env node
/**
 * CodeCheck Zero-Cost Automated Deal-Syncing Pipeline (Node.js 20+ ESM, 0 external packages)
 *
 * Syncs live deals & promo codes directly into Supabase PostgreSQL via the Supabase REST API:
 *   1. Shopify Brand Markdowns (starter CA/US brands + any `stores` row with `is_shopify = true`)
 *   2. Amazon.ca Top Price Drops (CamelCamelCamel CA RSS, pure regex)
 *   3. RedFlagDeals Canada (rfd-fyi JSON -> official RFD RSS fallback)
 *   4. Slickdeals Frontpage RSS & SmartCanucks CA RSS
 *   5. Optional Apify Hook (when APIFY_TOKEN & APIFY_ACTOR_ID are set)
 *
 * Env vars:
 *   SUPABASE_URL              (required unless --dry-run)
 *   SUPABASE_SERVICE_ROLE_KEY (required unless --dry-run; server/GitHub Actions only)
 *   APIFY_TOKEN               (optional)
 *   APIFY_ACTOR_ID            (optional)
 */

import crypto from "node:crypto";

const DRY_RUN = process.argv.includes("--dry-run");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const APIFY_TOKEN = (process.env.APIFY_TOKEN || "").trim();
const APIFY_ACTOR_ID = (process.env.APIFY_ACTOR_ID || "").trim();

const USER_AGENT =
  "Mozilla/5.0 (compatible; CodeCheckAutoSync/1.0; +https://codecheck-pwa.netlify.app)";

const STARTER_SHOPIFY_BRANDS = [
  { name: "Vessi", domain: "ca.vessi.com", region: "CA", category: "fashion", collection: "sale" },
  { name: "Tentree", domain: "tentree.ca", region: "CA", category: "fashion", collection: "sale" },
  { name: "Gymshark", domain: "ca.gymshark.com", region: "CA", category: "fashion", collection: "outlet" },
  { name: "Spigen", domain: "spigen.com", region: "Global", category: "electronics", collection: "sale" },
  { name: "dbrand", domain: "dbrand.com", region: "Global", category: "electronics", collection: "sale" },
  { name: "Kotn", domain: "kotn.com", region: "CA", category: "fashion", collection: "sale" },
];

const STOP_CODES = new Set([
  "CODE", "PROMO", "COUPON", "DEAL", "SALE", "FREE", "SHIP", "HTTP", "HTTPS",
  "HTML", "JSON", "NONE", "NULL", "TRUE", "FALSE", "CLICK", "HERE", "SAVE",
  "SHOP", "ORDER", "CART", "EXTRA", "ONLY", "ONLINE", "STORE", "VALID",
  "TODAY", "CHECK", "LINK", "DEALS", "PRICE", "APPLY", "USING", "WITH",
]);

const KNOWN_STORES = [
  { pattern: /amazon\.ca|amazon\s+ca/i, name: "Amazon.ca", domain: "amazon.ca", region: "CA", category: "electronics" },
  { pattern: /amazon\.com|amazon/i, name: "Amazon", domain: "amazon.com", region: "US", category: "electronics" },
  { pattern: /best\s*buy\s*(canada|ca)|bestbuy\.ca/i, name: "Best Buy Canada", domain: "bestbuy.ca", region: "CA", category: "electronics" },
  { pattern: /best\s*buy/i, name: "Best Buy", domain: "bestbuy.com", region: "US", category: "electronics" },
  { pattern: /walmart\.ca|walmart\s+canada/i, name: "Walmart Canada", domain: "walmart.ca", region: "CA", category: "household-home" },
  { pattern: /walmart/i, name: "Walmart", domain: "walmart.com", region: "US", category: "household-home" },
  { pattern: /canadian\s*tire/i, name: "Canadian Tire", domain: "canadiantire.ca", region: "CA", category: "household-home" },
  { pattern: /costco/i, name: "Costco", domain: "costco.ca", region: "CA", category: "groceries" },
  { pattern: /shoppers\s*drug\s*mart/i, name: "Shoppers Drug Mart", domain: "shoppersdrugmart.ca", region: "CA", category: "health-beauty" },
  { pattern: /home\s*depot/i, name: "Home Depot", domain: "homedepot.ca", region: "CA", category: "household-home" },
  { pattern: /canada\s*computers/i, name: "Canada Computers", domain: "canadacomputers.com", region: "CA", category: "electronics" },
  { pattern: /newegg/i, name: "Newegg.ca", domain: "newegg.ca", region: "CA", category: "electronics" },
  { pattern: /nike/i, name: "Nike", domain: "nike.com", region: "Global", category: "fashion" },
  { pattern: /adidas/i, name: "Adidas", domain: "adidas.ca", region: "CA", category: "fashion" },
  { pattern: /lululemon/i, name: "Lululemon", domain: "shop.lululemon.com", region: "Global", category: "fashion" },
  { pattern: /sephora/i, name: "Sephora", domain: "sephora.com", region: "Global", category: "health-beauty" },
  { pattern: /uber\s*eats/i, name: "Uber Eats", domain: "ubereats.com", region: "Global", category: "food-delivery" },
  { pattern: /doordash/i, name: "DoorDash", domain: "doordash.com", region: "Global", category: "food-delivery" },
  { pattern: /skip\s*the\s*dishes/i, name: "SkipTheDishes", domain: "skipthedishes.com", region: "CA", category: "food-delivery" },
  { pattern: /domino/i, name: "Domino's", domain: "dominos.ca", region: "CA", category: "food-delivery" },
  { pattern: /dell/i, name: "Dell", domain: "dell.com", region: "Global", category: "electronics" },
  { pattern: /lenovo/i, name: "Lenovo", domain: "lenovo.com", region: "Global", category: "electronics" },
  { pattern: /samsung/i, name: "Samsung", domain: "samsung.com", region: "Global", category: "electronics" },
  { pattern: /apple/i, name: "Apple", domain: "apple.com", region: "Global", category: "electronics" },
  { pattern: /target/i, name: "Target", domain: "target.com", region: "US", category: "household-home" },
  { pattern: /sport\s*chek/i, name: "Sport Chek", domain: "sportchek.ca", region: "CA", category: "fashion" },
  { pattern: /well\.ca/i, name: "Well.ca", domain: "well.ca", region: "CA", category: "health-beauty" },
];

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stableId(prefix, seed) {
  const hash = crypto.createHash("sha256").update(String(seed)).digest("hex").slice(0, 18);
  return `${prefix}_${hash}`;
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "store";
}

function normalizeCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1].trim() : "";
}

function extractImageFromXml(block) {
  const media =
    block.match(/<media:(?:thumbnail|content)[^>]+url=["']([^"']+)["']/i) ||
    block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i) ||
    block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (!media) return null;
  const url = media[1].replace(/&amp;/g, "&").trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

function parseRssItems(xml) {
  const items = [];
  const matches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of matches) {
    const rawTitle = extractTag(block, "title");
    const rawDesc = extractTag(block, "description") || extractTag(block, "content:encoded");
    const link = decodeHtml(extractTag(block, "link"));
    const guid = decodeHtml(extractTag(block, "guid")) || link || rawTitle;
    const pubDate = decodeHtml(extractTag(block, "pubDate"));
    const imageUrl = extractImageFromXml(block);
    const title = decodeHtml(rawTitle);
    const description = decodeHtml(rawDesc);
    if (title) {
      items.push({ title, description, link, guid, pubDate, imageUrl });
    }
  }
  return items;
}

function extractPromoCode(text) {
  const patterns = [
    /(?:use\s+|enter\s+|apply\s+)?(?:promo|coupon|discount|voucher)\s*code\s*[:#-]?\s*["'`]?([A-Z0-9][A-Z0-9_-]{3,19})["'`]?/i,
    /\bcode\s*[:#]\s*["'`]?([A-Z0-9][A-Z0-9_-]{3,19})["'`]?/i,
    /\bw\/\s*code\s+["'`]?([A-Z0-9][A-Z0-9_-]{3,19})["'`]?/i,
    /\bpromo\s*[:#]\s*["'`]?([A-Z0-9][A-Z0-9_-]{3,19})["'`]?/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const candidate = m[1].toUpperCase();
      if (!STOP_CODES.has(candidate) && /[A-Z]/.test(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

function extractDiscount(text) {
  const pct = text.match(/(\d{1,2})\s*%\s*off|down\s+(\d{1,2})%/i);
  if (pct) {
    const val = Number(pct[1] || pct[2]);
    if (val >= 5 && val <= 95) return { discountType: "percent", discountValue: val };
  }
  const fixed = text.match(/(?:save|off)\s*\$(\d+(?:\.\d{1,2})?)|\$(\d+(?:\.\d{1,2})?)\s*off/i);
  if (fixed) {
    const val = Number(fixed[1] || fixed[2]);
    if (val > 0 && val < 2000) return { discountType: "fixed", discountValue: val };
  }
  if (/free\s+shipping/i.test(text)) {
    return { discountType: "free_ship", discountValue: null };
  }
  if (/\bbogo\b|buy\s+one\s+get\s+one/i.test(text)) {
    return { discountType: "bogo", discountValue: null };
  }
  return { discountType: "percent", discountValue: null };
}

function extractPricePair(text) {
  const m = text.match(/\$(\d[\d,]*(?:\.\d{2})?)\s*(?:\(|from|was|reg\.?)\s*\$?(\d[\d,]*(?:\.\d{2})?)/i);
  if (m) {
    const a = Number(m[1].replace(/,/g, ""));
    const b = Number(m[2].replace(/,/g, ""));
    if (Number.isFinite(a) && Number.isFinite(b) && b > a && a > 0) {
      return { salePrice: a, originalPrice: b };
    }
  }
  const single = text.match(/\$(\d[\d,]*(?:\.\d{2})?)/);
  if (single) {
    const p = Number(single[1].replace(/,/g, ""));
    if (Number.isFinite(p) && p > 0) return { salePrice: p, originalPrice: null };
  }
  return { salePrice: null, originalPrice: null };
}

function inferStoreFromText(text, defaultRegion = "Global") {
  // Check bracketed merchant prefix like "[Best Buy]" or "[Amazon.ca]"
  const bracket = text.match(/^\[([^\]]{2,35})\]/);
  const searchStr = bracket ? `${bracket[1]} ${text}` : text;

  for (const s of KNOWN_STORES) {
    if (s.pattern.test(searchStr)) {
      return {
        name: s.name,
        domain: s.domain,
        region: s.region,
        category: s.category,
      };
    }
  }

  if (bracket) {
    const rawName = bracket[1].trim();
    const domain = `${rawName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.${defaultRegion === "CA" ? "ca" : "com"}`;
    if (domain.length > 4) {
      return { name: rawName, domain, region: defaultRegion, category: "electronics" };
    }
  }

  return null;
}

function inferCategory(text, fallback = "electronics") {
  const t = text.toLowerCase();
  if (/shoe|sneaker|hoodie|jacket|jeans|apparel|shirt|dress|boot|vessi|tentree|gymshark|kotn|nike|adidas/.test(t)) return "fashion";
  if (/pizza|uber\s*eats|doordash|skip|burger|restaurant|coffee|takeout|meal\s*kit/.test(t)) return "food-delivery";
  if (/grocery|detergent|pantry|snack|cereal|milk|chicken|costco/.test(t)) return "groceries";
  if (/air\s*fryer|vacuum|kitchen|mattress|furniture|drill|tool|lamp|home\s*depot|canadian\s*tire|ikea/.test(t)) return "household-home";
  if (/skincare|makeup|shampoo|vitamin|sephora|pharmacy|beauty/.test(t)) return "health-beauty";
  if (/flight|hotel|luggage|airline|travel/.test(t)) return "travel";
  if (/tire|motor\s*oil|dashcam|car\s+|auto/.test(t)) return "automotive";
  if (/vpn|software|saas|antivirus|cloud|adobe|microsoft\s*365/.test(t)) return "software";
  return fallback;
}

async function fetchText(url, timeoutMs = 12_000) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchJson(url, timeoutMs = 12_000) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Supabase REST Client (zero external dependencies)
// ---------------------------------------------------------------------------

class SupabaseRest {
  constructor(url, serviceRoleKey) {
    this.baseUrl = url;
    this.key = serviceRoleKey;
    this.storeCache = new Map(); // domain -> store row
    this.categoryCache = new Map(); // slug -> category id
  }

  async request(path, { method = "GET", body, prefer } = {}) {
    const headers = {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      "Content-Type": "application/json",
    };
    if (prefer) headers.Prefer = prefer;

    const res = await fetch(`${this.baseUrl}/rest/v1/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Supabase ${method} ${path} failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async loadCaches() {
    try {
      const cats = await this.request("categories?select=id,slug");
      for (const c of cats || []) this.categoryCache.set(c.slug, c.id);
    } catch {
      // Categories table optional
    }

    try {
      const stores = await this.request("stores?select=id,name,slug,domain,region,category,is_shopify");
      for (const s of stores || []) {
        this.storeCache.set(s.domain.toLowerCase(), s);
      }
    } catch {
      // Fallback if is_shopify column wasn't migrated yet
      const stores = await this.request("stores?select=id,name,slug,domain,region,category");
      for (const s of stores || []) {
        this.storeCache.set(s.domain.toLowerCase(), { ...s, is_shopify: false });
      }
    }
  }

  getShopifyStores() {
    const byDomain = new Map();
    for (const brand of STARTER_SHOPIFY_BRANDS) {
      byDomain.set(brand.domain.toLowerCase(), brand);
    }
    for (const store of this.storeCache.values()) {
      if (store.is_shopify && !byDomain.has(store.domain.toLowerCase())) {
        byDomain.set(store.domain.toLowerCase(), {
          name: store.name,
          domain: store.domain,
          region: store.region || "Global",
          category: store.category || "fashion",
          collection: "sale",
        });
      }
    }
    return Array.from(byDomain.values());
  }

  async ensureStore({ name, domain, region = "Global", category = "electronics", isShopify = false }) {
    const cleanDomain = domain.toLowerCase().replace(/^www\./, "").trim();
    const existing = this.storeCache.get(cleanDomain);
    if (existing) return existing;

    const payload = {
      id: stableId("store", cleanDomain),
      name: name.trim(),
      slug: slugify(name),
      domain: cleanDomain,
      region,
      category,
      logo_url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`,
      store_url: `https://${cleanDomain}`,
      ...(isShopify ? { is_shopify: true } : {}),
    };

    try {
      const rows = await this.request("stores?on_conflict=domain", {
        method: "POST",
        body: [payload],
        prefer: "resolution=merge-duplicates,return=representation",
      });
      const saved = Array.isArray(rows) ? rows[0] : payload;
      this.storeCache.set(cleanDomain, saved);
      return saved;
    } catch (err) {
      // Retry without is_shopify if column not migrated, or handle slug collision
      if (String(err.message).includes("is_shopify")) {
        delete payload.is_shopify;
      } else if (String(err.message).includes("slug")) {
        payload.slug = `${slugify(name)}-${cleanDomain.split(".")[0]}`.slice(0, 64);
      } else {
        throw err;
      }
      const rows = await this.request("stores?on_conflict=domain", {
        method: "POST",
        body: [payload],
        prefer: "resolution=merge-duplicates,return=representation",
      });
      const saved = Array.isArray(rows) ? rows[0] : payload;
      this.storeCache.set(cleanDomain, saved);
      return saved;
    }
  }

  async upsertCoupons(offers) {
    if (offers.length === 0) return 0;

    // Deduplicate batch by (store_id, normalized_code) so PostgREST doesn't reject intra-batch duplicates
    const deduped = new Map();
    const nowIso = new Date().toISOString();

    for (const offer of offers) {
      const store = await this.ensureStore({
        name: offer.storeName,
        domain: offer.storeDomain,
        region: offer.region,
        category: offer.category,
        isShopify: offer.isShopify,
      });

      const normCode = normalizeCode(offer.code);
      if (!normCode) continue;

      const key = `${store.id}:${normCode}`;
      const categoryId = this.categoryCache.get(offer.category) ?? null;

      deduped.set(key, {
        id: stableId("cpn", key),
        store_id: store.id,
        category_id: categoryId,
        code: offer.code.trim().toUpperCase(),
        normalized_code: normCode,
        offer_type: offer.offerType || "deal",
        title: offer.title.slice(0, 220),
        terms: offer.terms ? offer.terms.slice(0, 500) : null,
        discount_type: offer.discountType || "percent",
        discount_value: offer.discountValue ?? null,
        max_discount: offer.maxDiscount ?? null,
        min_spend: offer.minSpend ?? null,
        is_sitewide: Boolean(offer.isSitewide),
        new_users_only: Boolean(offer.newUsersOnly),
        is_app_exclusive: Boolean(offer.isAppExclusive),
        region: offer.region || "Global",
        url: offer.url || `https://${store.domain}`,
        product_name: offer.productName ? offer.productName.slice(0, 180) : null,
        product_url: offer.productUrl || null,
        product_image_url: offer.productImageUrl || null,
        sale_price: offer.salePrice ?? null,
        original_price: offer.originalPrice ?? null,
        source_name: offer.sourceName,
        source_url: offer.sourceUrl || null,
        start_date: nowIso,
        end_date: offer.endDate || null,
        is_ongoing: !offer.endDate,
        status: "active",
        success_count: 1,
        fail_count: 0,
        last_verified_at: nowIso,
        fetched_at: nowIso,
      });
    }

    const rows = Array.from(deduped.values());
    if (rows.length === 0) return 0;

    // Batch in chunks of 40
    let totalUpserted = 0;
    for (let i = 0; i < rows.length; i += 40) {
      const chunk = rows.slice(i, i + 40);
      try {
        await this.request("coupons?on_conflict=store_id,normalized_code", {
          method: "POST",
          body: chunk,
          prefer: "resolution=merge-duplicates,return=minimal",
        });
        totalUpserted += chunk.length;
      } catch (err) {
        // Fallback if sale_price / original_price columns haven't been migrated yet
        if (String(err.message).includes("sale_price") || String(err.message).includes("original_price")) {
          const stripped = chunk.map(({ sale_price, original_price, ...rest }) => rest);
          await this.request("coupons?on_conflict=store_id,normalized_code", {
            method: "POST",
            body: stripped,
            prefer: "resolution=merge-duplicates,return=minimal",
          });
          totalUpserted += stripped.length;
        } else {
          throw err;
        }
      }
    }

    return totalUpserted;
  }

  async logSyncRun({ itemsFetched, codesAdded, status }) {
    try {
      await this.request("sync_runs", {
        method: "POST",
        body: [
          {
            id: `sync_gh_${Date.now()}`,
            trigger_type: "cron",
            items_fetched: itemsFetched,
            codes_added: codesAdded,
            status,
            created_at: new Date().toISOString(),
          },
        ],
        prefer: "return=minimal",
      });
    } catch (err) {
      console.warn(`[sync_runs] Skipped logging run: ${err.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Source 1: Shopify Brand Markdowns
// ---------------------------------------------------------------------------

async function fetchShopifyMarkdowns(brands) {
  const offers = [];
  let fetched = 0;

  for (let i = 0; i < brands.length; i++) {
    const brand = brands[i];
    if (i > 0) await sleep(1200); // Respectful 1.2s delay between brands

    try {
      let data = null;
      const collection = brand.collection || "sale";
      const urls = [
        `https://${brand.domain}/collections/${collection}/products.json?limit=40`,
        `https://${brand.domain}/products.json?limit=40`,
      ];

      for (const u of urls) {
        try {
          const json = await fetchJson(u, 10_000);
          if (Array.isArray(json?.products) && json.products.length > 0) {
            data = json.products;
            break;
          }
        } catch {
          // Try fallback URL
        }
      }

      if (!data) continue;
      fetched += data.length;

      for (const product of data) {
        const variants = Array.isArray(product.variants) ? product.variants : [];
        let bestVariant = null;
        let bestPct = 0;

        for (const v of variants) {
          if (v.available === false) continue;
          const price = Number.parseFloat(v.price);
          const compareAt = Number.parseFloat(v.compare_at_price);
          if (!Number.isFinite(price) || !Number.isFinite(compareAt) || compareAt <= price || price <= 0) {
            continue;
          }
          const pct = Math.round(((compareAt - price) / compareAt) * 100);
          if (pct >= 10 && pct > bestPct) {
            bestPct = pct;
            bestVariant = { price, compareAt, pct };
          }
        }

        if (!bestVariant) continue;

        const productUrl = `https://${brand.domain}/products/${product.handle}`;
        const imageUrl = product.images?.[0]?.src || null;
        const code = `SHOP-${String(product.id || product.handle).slice(-10).toUpperCase()}`;

        offers.push({
          storeName: brand.name,
          storeDomain: brand.domain,
          region: brand.region || "Global",
          category: brand.category || "fashion",
          isShopify: true,
          offerType: "deal",
          code,
          title: `${product.title} — $${bestVariant.price.toFixed(2)} (was $${bestVariant.compareAt.toFixed(2)}, ${bestVariant.pct}% off)`,
          terms: `In-stock markdown on ${brand.name}. Discount applied automatically on product page.`,
          discountType: "percent",
          discountValue: bestVariant.pct,
          salePrice: bestVariant.price,
          originalPrice: bestVariant.compareAt,
          productName: product.title,
          productUrl,
          productImageUrl: imageUrl,
          url: productUrl,
          sourceName: "shopify",
          sourceUrl: `https://${brand.domain}/collections/${collection}`,
        });
      }
    } catch (err) {
      console.warn(`  [shopify:${brand.name}] skipped: ${err.message}`);
    }
  }

  return { fetched, offers };
}

// ---------------------------------------------------------------------------
// Source 2: Amazon.ca Top Price Drops (CamelCamelCamel RSS)
// ---------------------------------------------------------------------------

async function fetchAmazonCaDrops() {
  const xml = await fetchText("https://ca.camelcamelcamel.com/top_drops/feed", 12_000);
  const items = parseRssItems(xml).slice(0, 35);
  const offers = [];

  for (const item of items) {
    const asinMatch =
      item.link.match(/\/product\/([A-Z0-9]{10})/i) ||
      item.guid.match(/\b(B0[A-Z0-9]{8})\b/i) ||
      item.description.match(/\/dp\/([A-Z0-9]{10})/i);

    if (!asinMatch) continue;
    const asin = asinMatch[1].toUpperCase();

    const dropMatch = item.title.match(
      /^(.+?)\s*-\s*down\s+(\d+(?:\.\d+)?)%\s*\(\$?([\d,.]+)\)\s*to\s*\$?([\d,.]+)\s*from\s*\$?([\d,.]+)/i
    );

    const productName = dropMatch ? dropMatch[1].trim() : item.title.replace(/\s*-\s*down.*$/i, "").trim();
    const pctOff = dropMatch ? Math.round(Number(dropMatch[2])) : extractDiscount(item.title).discountValue;
    const salePrice = dropMatch ? Number(dropMatch[4].replace(/,/g, "")) : null;
    const originalPrice = dropMatch ? Number(dropMatch[5].replace(/,/g, "")) : null;
    const productUrl = `https://www.amazon.ca/dp/${asin}`;

    offers.push({
      storeName: "Amazon.ca",
      storeDomain: "amazon.ca",
      region: "CA",
      category: inferCategory(productName, "electronics"),
      offerType: "deal",
      code: `AMZ-${asin}`,
      title: salePrice && originalPrice
        ? `${productName} — $${salePrice.toFixed(2)} (was $${originalPrice.toFixed(2)})`
        : item.title,
      terms: `CamelCamelCamel CA tracked price drop${pctOff ? ` (${pctOff}% off)` : ""}. Verify live price on Amazon.ca.`,
      discountType: "percent",
      discountValue: pctOff || null,
      salePrice,
      originalPrice,
      productName,
      productUrl,
      productImageUrl: item.imageUrl,
      url: productUrl,
      sourceName: "amazon_drops",
      sourceUrl: item.link || `https://ca.camelcamelcamel.com/product/${asin}`,
    });
  }

  return { fetched: items.length, offers };
}

// ---------------------------------------------------------------------------
// Source 3: RedFlagDeals Canada (JSON -> RSS fallback)
// ---------------------------------------------------------------------------

async function fetchRedFlagDeals() {
  let rawItems = [];

  try {
    const json = await fetchJson("https://rfd-fyi.pages.dev/topics.json", 10_000);
    const list = Array.isArray(json) ? json : Array.isArray(json?.topics) ? json.topics : [];
    rawItems = list.slice(0, 40).map((t) => ({
      title: decodeHtml(t.title || t.topic_title || ""),
      description: decodeHtml(t.excerpt || t.description || t.dealer_name || ""),
      link: t.url || (t.topic_id ? `https://forums.redflagdeals.com/t-${t.topic_id}/` : "https://forums.redflagdeals.com/hot-deals-f9/"),
      dealer: t.dealer_name || t.dealer || "",
      imageUrl: t.thumbnail || t.image_url || null,
    }));
  } catch {
    const xml = await fetchText("https://forums.redflagdeals.com/feed/forum/9", 10_000);
    rawItems = parseRssItems(xml).slice(0, 40).map((i) => ({
      title: i.title,
      description: i.description,
      link: i.link,
      dealer: "",
      imageUrl: i.imageUrl,
    }));
  }

  const offers = [];
  for (const item of rawItems) {
    if (!item.title) continue;
    const fullText = `${item.dealer ? `[${item.dealer}] ` : ""}${item.title} ${item.description}`;
    const store = inferStoreFromText(fullText, "CA");
    if (!store) continue;

    const promoCode = extractPromoCode(fullText);
    const { discountType, discountValue } = extractDiscount(fullText);
    const { salePrice, originalPrice } = extractPricePair(fullText);
    const code = promoCode || `RFD-${stableId("d", item.link || item.title).slice(-8).toUpperCase()}`;

    offers.push({
      storeName: store.name,
      storeDomain: store.domain,
      region: "CA",
      category: inferCategory(fullText, store.category),
      offerType: promoCode ? "code" : "deal",
      code,
      title: item.title,
      terms: item.description ? item.description.slice(0, 300) : "Sourced from RedFlagDeals Hot Deals Canada.",
      discountType,
      discountValue,
      salePrice,
      originalPrice,
      productName: item.title,
      productUrl: item.link || null,
      productImageUrl: item.imageUrl || null,
      url: item.link || `https://${store.domain}`,
      sourceName: "rfd",
      sourceUrl: item.link || "https://forums.redflagdeals.com/hot-deals-f9/",
    });
  }

  return { fetched: rawItems.length, offers };
}

// ---------------------------------------------------------------------------
// Source 4: Slickdeals & SmartCanucks RSS
// ---------------------------------------------------------------------------

async function fetchRssFeedOffers({ url, sourceName, defaultRegion, codePrefix }) {
  const xml = await fetchText(url, 12_000);
  const items = parseRssItems(xml).slice(0, 30);
  const offers = [];

  for (const item of items) {
    const fullText = `${item.title} ${item.description}`;
    const store = inferStoreFromText(fullText, defaultRegion);
    const storeName = store?.name || (defaultRegion === "CA" ? "SmartCanucks Pick" : "Slickdeals Pick");
    const storeDomain = store?.domain || (defaultRegion === "CA" ? "smartcanucks.ca" : "slickdeals.net");
    const promoCode = extractPromoCode(fullText);
    const { discountType, discountValue } = extractDiscount(fullText);
    const { salePrice, originalPrice } = extractPricePair(fullText);
    const code = promoCode || `${codePrefix}-${stableId("d", item.guid || item.title).slice(-8).toUpperCase()}`;

    offers.push({
      storeName,
      storeDomain,
      region: store?.region || defaultRegion,
      category: inferCategory(fullText, store?.category || "electronics"),
      offerType: promoCode ? "code" : "deal",
      code,
      title: item.title,
      terms: item.description ? item.description.slice(0, 300) : `Sourced from ${sourceName}.`,
      discountType,
      discountValue,
      salePrice,
      originalPrice,
      productName: item.title,
      productUrl: item.link || null,
      productImageUrl: item.imageUrl || null,
      url: item.link || `https://${storeDomain}`,
      sourceName,
      sourceUrl: item.link || url,
    });
  }

  return { fetched: items.length, offers };
}

// ---------------------------------------------------------------------------
// Source 5: Optional Apify Dataset Hook
// ---------------------------------------------------------------------------

async function fetchApifyDataset() {
  if (!APIFY_TOKEN || !APIFY_ACTOR_ID) {
    return { skipped: true, fetched: 0, offers: [] };
  }

  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(APIFY_ACTOR_ID)}/runs/last/dataset/items?token=${encodeURIComponent(APIFY_TOKEN)}&limit=50`;
  const items = await fetchJson(endpoint, 15_000);
  if (!Array.isArray(items)) return { skipped: false, fetched: 0, offers: [] };

  const offers = [];
  for (const item of items) {
    const title = String(item.title || item.name || "").trim();
    const storeName = String(item.store || item.merchant || item.brand || "").trim();
    const rawUrl = String(item.url || item.productUrl || item.link || "").trim();
    if (!title || !storeName) continue;

    let domain = String(item.domain || "").trim().toLowerCase();
    if (!domain && rawUrl) {
      try {
        domain = new URL(rawUrl).hostname.replace(/^www\./, "").toLowerCase();
      } catch {
        domain = `${storeName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;
      }
    }
    if (!domain) domain = `${storeName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;

    const code = item.code
      ? normalizeCode(item.code)
      : `APF-${stableId("a", rawUrl || title).slice(-8).toUpperCase()}`;

    const salePrice = Number.isFinite(Number(item.price)) ? Number(item.price) : null;
    const originalPrice = Number.isFinite(Number(item.originalPrice || item.compareAtPrice))
      ? Number(item.originalPrice || item.compareAtPrice)
      : null;

    offers.push({
      storeName,
      storeDomain: domain,
      region: item.region || "Global",
      category: inferCategory(`${storeName} ${title}`, "electronics"),
      offerType: item.code ? "code" : "deal",
      code,
      title,
      terms: item.terms ? String(item.terms) : "Synced from Apify dataset.",
      discountType: "percent",
      discountValue:
        salePrice && originalPrice && originalPrice > salePrice
          ? Math.round(((originalPrice - salePrice) / originalPrice) * 100)
          : null,
      salePrice,
      originalPrice,
      productName: title,
      productUrl: rawUrl || null,
      productImageUrl: item.image || item.thumbnail || item.imageUrl || null,
      url: rawUrl || `https://${domain}`,
      sourceName: "apify",
      sourceUrl: rawUrl || null,
    });
  }

  return { skipped: false, fetched: items.length, offers };
}

// ---------------------------------------------------------------------------
// Main Runner
// ---------------------------------------------------------------------------

async function main() {
  const startedAt = Date.now();
  const effectiveDryRun = DRY_RUN || !SUPABASE_URL || !SUPABASE_KEY;

  if (!DRY_RUN && (!SUPABASE_URL || !SUPABASE_KEY)) {
    console.warn(
      "[CodeCheck Auto-Sync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — running in --dry-run mode (no DB writes)."
    );
  }

  const db = effectiveDryRun ? null : new SupabaseRest(SUPABASE_URL, SUPABASE_KEY);
  if (db) {
    await db.loadCaches();
  }

  const shopifyBrands = db ? db.getShopifyStores() : STARTER_SHOPIFY_BRANDS;

  const jobs = [
    { name: "shopify", run: () => fetchShopifyMarkdowns(shopifyBrands) },
    { name: "amazon_drops", run: () => fetchAmazonCaDrops() },
    { name: "rfd", run: () => fetchRedFlagDeals() },
    {
      name: "slickdeals",
      run: () =>
        fetchRssFeedOffers({
          url: "https://slickdeals.net/newsearch.php?mode=frontpage&searcharea=deals&searchin=first&rss=1",
          sourceName: "slickdeals",
          defaultRegion: "US",
          codePrefix: "SD",
        }),
    },
    {
      name: "smartcanucks",
      run: () =>
        fetchRssFeedOffers({
          url: "https://smartcanucks.ca/feed",
          sourceName: "smartcanucks",
          defaultRegion: "CA",
          codePrefix: "SC",
        }),
    },
    { name: "apify", run: () => fetchApifyDataset() },
  ];

  let totalFetched = 0;
  let totalUpserted = 0;
  let hadErrors = false;

  console.log(`[CodeCheck Auto-Sync] Starting (${effectiveDryRun ? "DRY RUN" : "LIVE SUPABASE"})...`);

  for (const job of jobs) {
    try {
      const res = await job.run();
      if (res.skipped) {
        console.log(`  - ${job.name}: skipped (not configured)`);
        continue;
      }

      const upserted = db ? await db.upsertCoupons(res.offers) : res.offers.length;
      totalFetched += res.fetched;
      totalUpserted += upserted;
      console.log(
        `  ✓ ${job.name}: fetched=${res.fetched} matched=${res.offers.length} ${db ? `upserted=${upserted}` : "(dry-run)"}`
      );
    } catch (err) {
      hadErrors = true;
      console.error(`  ✗ ${job.name}: failed (${err.message})`);
    }
  }

  if (db) {
    await db.logSyncRun({
      itemsFetched: totalFetched,
      codesAdded: totalUpserted,
      status: hadErrors ? "partial" : "success",
    });
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `[CodeCheck Auto-Sync] Done in ${elapsedSec}s — totalFetched=${totalFetched}, totalUpserted=${totalUpserted}, status=${hadErrors ? "partial" : "success"}`
  );
}

main().catch((err) => {
  console.error("[CodeCheck Auto-Sync] Fatal error:", err);
  process.exitCode = 1;
});
