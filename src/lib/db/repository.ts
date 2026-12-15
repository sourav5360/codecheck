import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "./prisma";
import { buildSeedOffers } from "../providers/mock-seed-adapter";
import { BRAND_DIRECTORY } from "../providers/brand-directory";
import { SEED_STORE_PERKS } from "../providers/brand-perks";
import {
  AmazonDropsProvider,
  DealNewsRssProvider,
  DiscountDbProvider,
  RedFlagDealsProvider,
  SlickdealsProvider,
  SmartCanucksProvider,
  YouTubeCreatorProvider,
} from "../providers";
import { extractOffersFromFeedItems } from "../extractor/llm-extractor";
import {
  CATEGORIES_LIST,
  type CategoryDTO,
  type CouponDTO,
  type CouponQueryParams,
  type CouponStatus,
  type DiscountType,
  type ExtractedOffer,
  type FailureReason,
  type OfferType,
  type PerkType,
  type PriceWatchDTO,
  type RawFeedItem,
  type Region,
  type SourceName,
  type StoreCategorySlug,
  type StoreDTO,
  type StorePerkDTO,
  type StoreWithPerksDTO,
  type SyncRunDTO,
  type SyncSummary,
  type WatchlistDTO,
} from "../types";
import {
  computeSuccessRate,
  extractRootDomain,
  inferDiscountScore,
  normalizeCode,
  normalizeRegion,
  shouldAutoDemote,
  slugifyCategory,
  slugifyStore,
} from "../utils";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const MANUAL_COOLDOWN_MS = 5 * 60 * 1000;

interface MemoryState {
  categories: CategoryDTO[];
  stores: StoreDTO[];
  perks: StorePerkDTO[];
  coupons: CouponDTO[];
  syncItems: Set<string>;
  syncRuns: SyncRunDTO[];
  lastSyncSummary: SyncSummary | null;
  verificationLogs: Array<{
    id: string;
    couponId: string;
    worked: boolean;
    failureReason: FailureReason | null;
    createdAt: string;
  }>;
  watchlists: WatchlistDTO[];
  priceWatches: PriceWatchDTO[];
  productSearchCache: Map<
    string,
    { provider: string; resultsJson: string; expiresAt: number }
  >;
  flyerCache: Map<string, { resultsJson: string; expiresAt: number }>;
  pushSubscriptions: Array<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    couponId: string | null;
    notifyAt: string | null;
    sentAt: string | null;
    isWatchlistSubscriber: boolean;
  }>;
}

const globalMemory = globalThis as unknown as {
  __codecheckV2Memory?: MemoryState;
};

function parsePortals(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function getMemoryState(): MemoryState {
  if (globalMemory.__codecheckV2Memory) {
    return globalMemory.__codecheckV2Memory;
  }

  const categories: CategoryDTO[] = CATEGORIES_LIST.map((c, idx) => ({
    id: `cat_${idx + 1}`,
    name: c.name,
    slug: c.slug,
  }));
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const stores: StoreDTO[] = BRAND_DIRECTORY.map((s, idx) => ({
    id: `store_${idx + 1}`,
    name: s.name,
    slug: s.slug,
    domain: s.domain,
    region: s.region,
    category: s.category,
    logoUrl: s.logoUrl,
    storeUrl: s.storeUrl,
    cashbackPortals: s.cashbackPortals,
    stackingNote: s.stackingNote,
    discountTip: s.discountTip,
    lastExternalFetchAt: null,
  }));
  const storeByDomain = new Map(stores.map((s) => [s.domain, s]));

  const perks: StorePerkDTO[] = [];
  for (let i = 0; i < SEED_STORE_PERKS.length; i++) {
    const p = SEED_STORE_PERKS[i];
    const store = storeByDomain.get(p.domain);
    if (!store) continue;
    perks.push({
      id: `perk_${i + 1}`,
      storeId: store.id,
      perkType: p.perkType,
      provider: p.provider,
      discountSummary: p.discountSummary,
      claimUrl: p.claimUrl,
      stackableNote: p.stackableNote ?? null,
      verifiedAt: new Date().toISOString(),
    });
  }

  const seedOffers = buildSeedOffers();
  const coupons: CouponDTO[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < seedOffers.length; i++) {
    const offer = seedOffers[i];
    const domain = offer.store_domain.toLowerCase();
    let store = storeByDomain.get(domain);
    if (!store) {
      store = {
        id: `store_${stores.length + 1}`,
        name: offer.store_name,
        slug: slugifyStore(offer.store_name),
        domain,
        region: offer.region,
        category: mapCouponCatToStoreCat(offer.category),
        logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
        storeUrl: `https://${domain}`,
        cashbackPortals: [],
        stackingNote: null,
        discountTip: null,
        lastExternalFetchAt: null,
      };
      stores.push(store);
      storeByDomain.set(domain, store);
    }

    const normalized = normalizeCode(offer.code);
    const dedupeKey = `${store.id}:${normalized}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const category = categoryBySlug.get(slugifyCategory(offer.category)) ?? null;
    const successCount = offer.success_count ?? 12;
    const failCount = offer.fail_count ?? 1;
    const endDate = offer.end_date ?? null;
    const isExpired = endDate ? new Date(endDate).getTime() <= Date.now() : false;
    const status: CouponStatus =
      offer.status === "suspended" ? "suspended" : isExpired ? "expired" : "active";

    coupons.push({
      id: `cpn_${i + 1}`,
      storeId: store.id,
      categoryId: category?.id ?? null,
      code: offer.code.trim().toUpperCase(),
      normalizedCode: normalized,
      offerType: offer.offer_type,
      title: offer.title,
      terms: offer.terms,
      discountType: offer.discount_type,
      discountValue: offer.discount_value,
      maxDiscount: offer.max_discount,
      minSpend: offer.min_spend,
      isSitewide: Boolean(offer.is_sitewide),
      newUsersOnly: Boolean(offer.new_users_only),
      isAppExclusive: Boolean(offer.is_app_exclusive),
      region: normalizeRegion(offer.region),
      url: offer.url ?? store.storeUrl,
      productName: offer.product_name ?? null,
      productUrl: offer.product_url ?? null,
      productImageUrl: offer.product_image_url ?? null,
      salePrice: offer.sale_price ?? null,
      originalPrice: offer.original_price ?? null,
      sourceName: offer.source_name,
      sourceUrl: offer.source_url ?? null,
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      endDate,
      isOngoing: !endDate,
      status,
      successCount,
      failCount,
      successRate: computeSuccessRate(successCount, failCount),
      totalVotes: successCount + failCount,
      lastVerifiedAt: offer.last_verified_at ?? new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        domain: store.domain,
        region: store.region,
        logoUrl: store.logoUrl,
        storeUrl: store.storeUrl,
      },
      category: category
        ? { id: category.id, name: category.name, slug: category.slug }
        : null,
    });
  }

  globalMemory.__codecheckV2Memory = {
    categories,
    stores,
    perks,
    coupons,
    syncItems: new Set(),
    syncRuns: [
      {
        id: "sync_initial",
        triggerType: "cron",
        itemsFetched: coupons.length,
        codesAdded: coupons.length,
        status: "success",
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      },
    ],
    lastSyncSummary: null,
    verificationLogs: [],
    watchlists: [],
    priceWatches: [],
    productSearchCache: new Map(),
    flyerCache: new Map(),
    pushSubscriptions: [],
  };

  return globalMemory.__codecheckV2Memory;
}

type PrismaCouponWithRelations = Prisma.CouponGetPayload<{
  include: { store: true; category: true };
}>;

function mapPrismaCoupon(row: PrismaCouponWithRelations): CouponDTO {
  return {
    id: row.id,
    storeId: row.storeId,
    categoryId: row.categoryId,
    code: row.code,
    normalizedCode: row.normalizedCode,
    offerType: (row.offerType === "deal" || row.offerType === "clip_coupon"
      ? row.offerType
      : "code") as OfferType,
    title: row.title,
    terms: row.terms,
    discountType: row.discountType as DiscountType,
    discountValue: row.discountValue,
    maxDiscount: row.maxDiscount,
    minSpend: row.minSpend,
    isSitewide: row.isSitewide,
    newUsersOnly: row.newUsersOnly,
    isAppExclusive: row.isAppExclusive,
    region: normalizeRegion(row.region),
    url: row.url,
    productName: row.productName,
    productUrl: row.productUrl,
    productImageUrl: row.productImageUrl,
    salePrice: row.salePrice,
    originalPrice: row.originalPrice,
    sourceName: (row.sourceName as SourceName) ?? "seed",
    sourceUrl: row.sourceUrl,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    endDate: row.endDate ? row.endDate.toISOString() : null,
    isOngoing: row.isOngoing,
    status: row.status as CouponStatus,
    successCount: row.successCount,
    failCount: row.failCount,
    successRate: computeSuccessRate(row.successCount, row.failCount),
    totalVotes: row.successCount + row.failCount,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    fetchedAt: row.fetchedAt.toISOString(),
    store: {
      id: row.store.id,
      name: row.store.name,
      slug: row.store.slug,
      domain: row.store.domain,
      region: normalizeRegion(row.store.region),
      logoUrl: row.store.logoUrl,
      storeUrl: row.store.storeUrl,
    },
    category: row.category
      ? { id: row.category.id, name: row.category.name, slug: row.category.slug }
      : null,
  };
}

function sortCoupons(
  items: CouponDTO[],
  sort: CouponQueryParams["sort"] = "best_verified"
): CouponDTO[] {
  const copy = [...items];
  switch (sort) {
    case "highest_discount":
      return copy.sort((a, b) => {
        const diff =
          inferDiscountScore(b.discountType, b.discountValue) -
          inferDiscountScore(a.discountType, a.discountValue);
        return diff !== 0 ? diff : b.successRate - a.successRate;
      });
    case "expiring_soonest":
      return copy.sort((a, b) => {
        const aTime =
          a.endDate && !a.isOngoing
            ? new Date(a.endDate).getTime()
            : Number.MAX_SAFE_INTEGER;
        const bTime =
          b.endDate && !b.isOngoing
            ? new Date(b.endDate).getTime()
            : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
    case "newest":
      return copy.sort((a, b) => {
        const aTime = new Date(a.fetchedAt).getTime();
        const bTime = new Date(b.fetchedAt).getTime();
        return bTime - aTime;
      });
    case "best_verified":
    default:
      return copy.sort((a, b) => {
        const scoreA = a.successRate + Math.min(15, Math.log2(a.totalVotes + 1) * 3);
        const scoreB = b.successRate + Math.min(15, Math.log2(b.totalVotes + 1) * 3);
        if (Math.abs(scoreB - scoreA) > 0.5) return scoreB - scoreA;
        const aTime = a.lastVerifiedAt ? new Date(a.lastVerifiedAt).getTime() : 0;
        const bTime = b.lastVerifiedAt ? new Date(b.lastVerifiedAt).getTime() : 0;
        return bTime - aTime;
      });
  }
}

export async function listCoupons(params: CouponQueryParams = {}): Promise<CouponDTO[]> {
  const now = new Date();
  const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const where: Prisma.CouponWhereInput = {
        status: params.includeExpired ? { in: ["active", "expired"] } : "active",
      };

      const effectiveOfferMode =
        params.offerMode ?? (params.codesOnly ? "codes" : "all");

      if (effectiveOfferMode === "codes") {
        where.offerType = "code";
      } else if (effectiveOfferMode === "amazon_drops") {
        where.AND = [
          ...(Array.isArray(where.AND) ? where.AND : []),
          {
            OR: [
              { store: { domain: "amazon.ca" } },
              { sourceName: "amazon_drops" },
            ],
          },
        ];
      }

      if (!params.includeExpired) {
        if (params.expiring48h) {
          where.endDate = { gt: now, lte: in48h };
          where.isOngoing = false;
        } else {
          where.OR = [{ endDate: null }, { endDate: { gt: now } }];
        }
      }

      if (params.region && params.region !== "all" && params.region !== "Global") {
        where.region = { in: [params.region, "Global"] };
      }

      if (params.category && params.category !== "all") {
        where.category = { slug: params.category };
      }

      if (params.storeId) where.storeId = params.storeId;
      if (params.storeSlug) where.store = { slug: params.storeSlug.toLowerCase() };
      if (params.storeDomain) where.store = { domain: params.storeDomain.toLowerCase() };

      if (params.q && params.q.trim()) {
        const q = params.q.trim();
        where.AND = [
          {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
              { store: { name: { contains: q, mode: "insensitive" } } },
              { store: { domain: { contains: q, mode: "insensitive" } } },
              { category: { name: { contains: q, mode: "insensitive" } } },
            ],
          },
        ];
      }

      const rows = await prisma.coupon.findMany({
        where,
        include: { store: true, category: true },
        take: params.limit ?? 150,
      });

      return sortCoupons(rows.map(mapPrismaCoupon), params.sort);
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const nowMs = now.getTime();
  const in48hMs = in48h.getTime();
  const q = params.q?.trim().toLowerCase() ?? "";
  const effectiveOfferMode =
    params.offerMode ?? (params.codesOnly ? "codes" : "all");

  const filtered = mem.coupons.filter((c) => {
    if (effectiveOfferMode === "codes" && c.offerType !== "code") return false;
    if (
      effectiveOfferMode === "amazon_drops" &&
      c.store.domain !== "amazon.ca" &&
      c.sourceName !== "amazon_drops"
    ) {
      return false;
    }

    if (params.includeExpired) {
      if (c.status !== "active" && c.status !== "expired") return false;
    } else {
      if (c.status !== "active") return false;
      const endMs = c.endDate ? new Date(c.endDate).getTime() : null;
      if (endMs !== null && endMs <= nowMs) return false;
      if (params.expiring48h) {
        if (c.isOngoing || endMs === null || endMs > in48hMs) return false;
      }
    }

    if (params.region && params.region !== "all" && params.region !== "Global") {
      if (c.region !== params.region && c.region !== "Global") return false;
    }

    if (params.category && params.category !== "all") {
      if (c.category?.slug !== params.category) return false;
    }

    if (params.storeId && c.storeId !== params.storeId) return false;
    if (params.storeSlug && c.store.slug.toLowerCase() !== params.storeSlug.toLowerCase())
      return false;
    if (params.storeDomain && c.store.domain.toLowerCase() !== params.storeDomain.toLowerCase())
      return false;

    if (q) {
      const hay = `${c.store.name} ${c.store.domain} ${c.title} ${c.code} ${c.category?.name ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const sorted = sortCoupons(filtered, params.sort);
  return params.limit ? sorted.slice(0, params.limit) : sorted;
}

export async function listStores(region?: Region | "all"): Promise<StoreDTO[]> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const stores = await prisma.store.findMany({
        where:
          region && region !== "all" && region !== "Global"
            ? { region: { in: [region, "Global"] } }
            : undefined,
        include: {
          coupons: {
            where: {
              status: "active",
              offerType: "code",
              OR: [{ endDate: null }, { endDate: { gt: now } }],
            },
            select: { id: true },
          },
        },
        orderBy: { name: "asc" },
      });

      return stores.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        domain: s.domain,
        region: normalizeRegion(s.region),
        category: (s.category as StoreCategorySlug) || "electronics",
        logoUrl: s.logoUrl,
        storeUrl: s.storeUrl,
        cashbackPortals: parsePortals(s.cashbackPortalsJson),
        stackingNote: s.stackingNote,
        discountTip: s.discountTip,
        lastExternalFetchAt: s.lastExternalFetchAt ? s.lastExternalFetchAt.toISOString() : null,
        activeCouponCount: s.coupons.length,
      }));
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const nowMs = now.getTime();
  return mem.stores
    .filter((s) => {
      if (!region || region === "all" || region === "Global") return true;
      return s.region === region || s.region === "Global";
    })
    .map((s) => ({
      ...s,
      activeCouponCount: mem.coupons.filter((c) => {
        if (c.storeId !== s.id || c.status !== "active" || c.offerType !== "code")
          return false;
        return !c.endDate || new Date(c.endDate).getTime() > nowMs;
      }).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function upsertExtractedOffers(
  offers: ExtractedOffer[]
): Promise<{ added: number; updated: number }> {
  const now = new Date();
  let added = 0;
  let updated = 0;
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const categories = await prisma.category.findMany();
      const catMap = new Map(categories.map((c) => [c.slug, c.id]));

      for (const offer of offers) {
        if (!offer.code || !offer.store_name || !offer.store_domain) continue;
        const domain = offer.store_domain.toLowerCase().replace(/^www\./, "");
        const store = await prisma.store.upsert({
          where: { domain },
          update: {},
          create: {
            name: offer.store_name.trim(),
            slug: slugifyStore(offer.store_name),
            domain,
            region: normalizeRegion(offer.region),
            category: mapCouponCatToStoreCat(offer.category),
            logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
            storeUrl: `https://${domain}`,
          },
        });

        const normalized = normalizeCode(offer.code);
        const existing = await prisma.coupon.findUnique({
          where: {
            coupons_store_normalized_code_key: {
              storeId: store.id,
              normalizedCode: normalized,
            },
          },
        });

        const endDate = offer.end_date ? new Date(offer.end_date) : null;
        const isExpired = endDate ? endDate.getTime() <= now.getTime() : false;
        const categoryId = catMap.get(slugifyCategory(offer.category)) ?? null;

        if (existing) {
          await prisma.coupon.update({
            where: { id: existing.id },
            data: {
              title: offer.title,
              terms: offer.terms ?? existing.terms,
              productName: offer.product_name ?? existing.productName,
              productUrl: offer.product_url ?? existing.productUrl,
              productImageUrl: offer.product_image_url ?? existing.productImageUrl,
              endDate: endDate ?? existing.endDate,
              isOngoing: !(endDate ?? existing.endDate),
              status: isExpired ? "expired" : existing.status,
              fetchedAt: now,
            },
          });
          updated++;
        } else {
          await prisma.coupon.create({
            data: {
              storeId: store.id,
              categoryId,
              code: offer.code.trim().toUpperCase(),
              normalizedCode: normalized,
              offerType: offer.offer_type,
              title: offer.title,
              terms: offer.terms,
              discountType: offer.discount_type,
              discountValue: offer.discount_value,
              maxDiscount: offer.max_discount,
              minSpend: offer.min_spend,
              isSitewide: Boolean(offer.is_sitewide),
              newUsersOnly: Boolean(offer.new_users_only),
              isAppExclusive: Boolean(offer.is_app_exclusive),
              region: normalizeRegion(offer.region),
              url: offer.url ?? store.storeUrl,
              productName: offer.product_name ?? null,
              productUrl: offer.product_url ?? null,
              productImageUrl: offer.product_image_url ?? null,
              salePrice: offer.sale_price ?? null,
              originalPrice: offer.original_price ?? null,
              sourceName: offer.source_name,
              sourceUrl: offer.source_url ?? null,
              startDate: now,
              endDate,
              isOngoing: !endDate,
              status: isExpired ? "expired" : "active",
              successCount: offer.success_count ?? 1,
              failCount: offer.fail_count ?? 0,
              lastVerifiedAt: now,
              fetchedAt: now,
            },
          });
          added++;
        }
      }

      return { added, updated };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  for (const offer of offers) {
    if (!offer.code || !offer.store_name || !offer.store_domain) continue;
    const domain = offer.store_domain.toLowerCase().replace(/^www\./, "");
    let store = mem.stores.find((s) => s.domain === domain);
    if (!store) {
      store = {
        id: `store_${mem.stores.length + 1}`,
        name: offer.store_name.trim(),
        slug: slugifyStore(offer.store_name),
        domain,
        region: normalizeRegion(offer.region),
        category: mapCouponCatToStoreCat(offer.category),
        logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
        storeUrl: `https://${domain}`,
        cashbackPortals: [],
        stackingNote: null,
        discountTip: null,
        lastExternalFetchAt: null,
      };
      mem.stores.push(store);
    }

    const normalized = normalizeCode(offer.code);
    const existing = mem.coupons.find(
      (c) => c.storeId === store.id && c.normalizedCode === normalized
    );
    const endDate = offer.end_date ?? null;
    const isExpired = endDate ? new Date(endDate).getTime() <= now.getTime() : false;
    const category =
      mem.categories.find((c) => c.slug === slugifyCategory(offer.category)) ?? null;

    if (existing) {
      existing.title = offer.title;
      existing.terms = offer.terms ?? existing.terms;
      existing.fetchedAt = now.toISOString();
      updated++;
    } else {
      mem.coupons.push({
        id: `cpn_live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        storeId: store.id,
        categoryId: category?.id ?? null,
        code: offer.code.trim().toUpperCase(),
        normalizedCode: normalized,
        offerType: offer.offer_type,
        title: offer.title,
        terms: offer.terms,
        discountType: offer.discount_type,
        discountValue: offer.discount_value,
        maxDiscount: offer.max_discount,
        minSpend: offer.min_spend,
        isSitewide: Boolean(offer.is_sitewide),
        newUsersOnly: Boolean(offer.new_users_only),
        isAppExclusive: Boolean(offer.is_app_exclusive),
        region: normalizeRegion(offer.region),
        url: offer.url ?? store.storeUrl,
        productName: offer.product_name ?? null,
        productUrl: offer.product_url ?? null,
        productImageUrl: offer.product_image_url ?? null,
        salePrice: offer.sale_price ?? null,
        originalPrice: offer.original_price ?? null,
        sourceName: offer.source_name,
        sourceUrl: offer.source_url ?? null,
        startDate: now.toISOString(),
        endDate,
        isOngoing: !endDate,
        status: isExpired ? "expired" : "active",
        successCount: offer.success_count ?? 1,
        failCount: offer.fail_count ?? 0,
        successRate: computeSuccessRate(offer.success_count ?? 1, offer.fail_count ?? 0),
        totalVotes: (offer.success_count ?? 1) + (offer.fail_count ?? 0),
        lastVerifiedAt: now.toISOString(),
        fetchedAt: now.toISOString(),
        store: {
          id: store.id,
          name: store.name,
          slug: store.slug,
          domain: store.domain,
          region: store.region,
          logoUrl: store.logoUrl,
          storeUrl: store.storeUrl,
        },
        category: category
          ? { id: category.id, name: category.name, slug: category.slug }
          : null,
      });
      added++;
    }
  }

  return { added, updated };
}

/**
 * Fetches store-level codes from DiscountDB on demand with a 6-hour cache TTL.
 * Fails silently if the public API times out or rate-limits.
 */
export async function refreshStoreFromDiscountDb(domain: string): Promise<number> {
  const cleanDomain = domain.toLowerCase().replace(/^www\./, "").trim();
  if (!cleanDomain.includes(".")) return 0;

  const prisma = getPrismaClient();
  const now = new Date();

  if (prisma) {
    try {
      const existingStore = await prisma.store.findUnique({ where: { domain: cleanDomain } });
      if (
        existingStore?.lastExternalFetchAt &&
        now.getTime() - existingStore.lastExternalFetchAt.getTime() < SIX_HOURS_MS
      ) {
        return 0;
      }

      const provider = new DiscountDbProvider();
      const { offers = [] } = await provider.fetch({ domain: cleanDomain });
      if (offers.length > 0) {
        await upsertExtractedOffers(offers);
      }

      if (existingStore) {
        await prisma.store.update({
          where: { id: existingStore.id },
          data: { lastExternalFetchAt: now },
        });
      }
      return offers.length;
    } catch {
      return 0;
    }
  }

  const mem = getMemoryState();
  const existingStore = mem.stores.find((s) => s.domain === cleanDomain);
  if (
    existingStore?.lastExternalFetchAt &&
    now.getTime() - new Date(existingStore.lastExternalFetchAt).getTime() < SIX_HOURS_MS
  ) {
    return 0;
  }

  try {
    const provider = new DiscountDbProvider();
    const { offers = [] } = await provider.fetch({ domain: cleanDomain });
    if (offers.length > 0) {
      await upsertExtractedOffers(offers);
    }
    if (existingStore) {
      existingStore.lastExternalFetchAt = now.toISOString();
    }
    return offers.length;
  } catch {
    return 0;
  }
}

export async function getStoreWithCoupons(
  slugOrDomain: string,
  options?: { fetchExternal?: boolean }
): Promise<{
  store: StoreDTO;
  activeCoupons: CouponDTO[];
  recentlyExpiredCoupons: CouponDTO[];
  perks: StorePerkDTO[];
} | null> {
  const key = slugOrDomain.toLowerCase().trim();
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      let store = await prisma.store.findFirst({
        where: { OR: [{ slug: key }, { domain: key }] },
        include: {
          coupons: {
            where: { status: { in: ["active", "expired"] } },
            include: { store: true, category: true },
          },
          perks: true,
        },
      });

      if (options?.fetchExternal) {
        const domainToFetch = store?.domain ?? (key.includes(".") ? key : null);
        if (domainToFetch) {
          const addedCount = await refreshStoreFromDiscountDb(domainToFetch);
          if (addedCount > 0 || !store) {
            store = await prisma.store.findFirst({
              where: { OR: [{ slug: key }, { domain: domainToFetch }] },
              include: {
                coupons: {
                  where: { status: { in: ["active", "expired"] } },
                  include: { store: true, category: true },
                },
                perks: true,
              },
            });
          }
        }
      }

      if (!store) return null;

      const all = store.coupons.map(mapPrismaCoupon);
      const activeCoupons = sortCoupons(
        all.filter(
          (c) =>
            c.status === "active" &&
            (!c.endDate || new Date(c.endDate).getTime() > now.getTime())
        ),
        "best_verified"
      );
      const recentlyExpiredCoupons = all
        .filter(
          (c) =>
            c.status === "expired" ||
            (c.endDate && new Date(c.endDate).getTime() <= now.getTime())
        )
        .sort(
          (a, b) =>
            new Date(b.endDate ?? 0).getTime() - new Date(a.endDate ?? 0).getTime()
        );

      return {
        store: {
          id: store.id,
          name: store.name,
          slug: store.slug,
          domain: store.domain,
          region: normalizeRegion(store.region),
          category: (store.category as StoreCategorySlug) || "electronics",
          logoUrl: store.logoUrl,
          storeUrl: store.storeUrl,
          cashbackPortals: parsePortals(store.cashbackPortalsJson),
          stackingNote: store.stackingNote,
          discountTip: store.discountTip,
          lastExternalFetchAt: store.lastExternalFetchAt
            ? store.lastExternalFetchAt.toISOString()
            : null,
          activeCouponCount: activeCoupons.length,
        },
        activeCoupons,
        recentlyExpiredCoupons,
        perks: store.perks.map((p) => ({
          id: p.id,
          storeId: p.storeId,
          perkType: p.perkType as PerkType,
          provider: p.provider,
          discountSummary: p.discountSummary,
          claimUrl: p.claimUrl,
          stackableNote: p.stackableNote,
          verifiedAt: p.verifiedAt.toISOString(),
        })),
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  let store = mem.stores.find(
    (s) => s.slug.toLowerCase() === key || s.domain.toLowerCase() === key
  );

  if (options?.fetchExternal) {
    const domainToFetch = store?.domain ?? (key.includes(".") ? key : null);
    if (domainToFetch) {
      await refreshStoreFromDiscountDb(domainToFetch);
      store = mem.stores.find(
        (s) => s.slug.toLowerCase() === key || s.domain.toLowerCase() === domainToFetch
      );
    }
  }

  if (!store) return null;

  const nowMs = now.getTime();
  const storeCoupons = mem.coupons.filter(
    (c) => c.storeId === store.id && (c.status === "active" || c.status === "expired")
  );
  const activeCoupons = sortCoupons(
    storeCoupons.filter(
      (c) => c.status === "active" && (!c.endDate || new Date(c.endDate).getTime() > nowMs)
    ),
    "best_verified"
  );
  const recentlyExpiredCoupons = storeCoupons
    .filter(
      (c) => c.status === "expired" || (c.endDate && new Date(c.endDate).getTime() <= nowMs)
    )
    .sort((a, b) => new Date(b.endDate ?? 0).getTime() - new Date(a.endDate ?? 0).getTime());

  return {
    store: { ...store, activeCouponCount: activeCoupons.length },
    activeCoupons,
    recentlyExpiredCoupons,
    perks: mem.perks.filter((p) => p.storeId === store.id),
  };
}

export async function listStoresWithPerks(params?: {
  region?: Region | "all";
  category?: string;
}): Promise<StoreWithPerksDTO[]> {
  const region = params?.region ?? "Global";
  const category = params?.category ?? "all";
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const stores = await prisma.store.findMany({
        where: {
          perks: { some: {} },
          ...(region && region !== "all" && region !== "Global"
            ? { region: { in: [region, "Global"] } }
            : {}),
        },
        include: { perks: true },
        orderBy: { name: "asc" },
      });

      return stores
        .filter((s) => {
          if (!category || category === "all") return true;
          return s.category === mapCouponCatToStoreCat(category) || s.category === category;
        })
        .map((s) => ({
          store: {
            id: s.id,
            name: s.name,
            slug: s.slug,
            domain: s.domain,
            region: normalizeRegion(s.region),
            category: (s.category as StoreCategorySlug) || "electronics",
            logoUrl: s.logoUrl,
            storeUrl: s.storeUrl,
            cashbackPortals: parsePortals(s.cashbackPortalsJson),
            stackingNote: s.stackingNote,
            discountTip: s.discountTip,
            lastExternalFetchAt: s.lastExternalFetchAt
              ? s.lastExternalFetchAt.toISOString()
              : null,
          },
          perks: s.perks.map((p) => ({
            id: p.id,
            storeId: p.storeId,
            perkType: p.perkType as PerkType,
            provider: p.provider,
            discountSummary: p.discountSummary,
            claimUrl: p.claimUrl,
            stackableNote: p.stackableNote,
            verifiedAt: p.verifiedAt.toISOString(),
          })),
        }));
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const perksByStore = new Map<string, StorePerkDTO[]>();
  for (const p of mem.perks) {
    const arr = perksByStore.get(p.storeId) ?? [];
    arr.push(p);
    perksByStore.set(p.storeId, arr);
  }

  return mem.stores
    .filter((s) => {
      if (!perksByStore.has(s.id)) return false;
      if (region && region !== "all" && region !== "Global") {
        if (s.region !== region && s.region !== "Global") return false;
      }
      if (category && category !== "all") {
        const mapped = mapCouponCatToStoreCat(category);
        if (s.category !== mapped && s.category !== category) return false;
      }
      return true;
    })
    .map((store) => ({
      store,
      perks: perksByStore.get(store.id) ?? [],
    }))
    .sort((a, b) => a.store.name.localeCompare(b.store.name));
}

export async function recordVerification(input: {
  couponId: string;
  worked: boolean;
  failureReason?: FailureReason | null;
}): Promise<{ coupon: CouponDTO; demoted: boolean } | null> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const existing = await prisma.coupon.findUnique({ where: { id: input.couponId } });
      if (!existing) return null;

      const nextSuccess = existing.successCount + (input.worked ? 1 : 0);
      const nextFail = existing.failCount + (input.worked ? 0 : 1);
      const demote = shouldAutoDemote(nextSuccess, nextFail);

      const [, updated] = await prisma.$transaction([
        prisma.verificationLog.create({
          data: {
            couponId: input.couponId,
            worked: input.worked,
            failureReason: input.worked ? null : (input.failureReason ?? null),
          },
        }),
        prisma.coupon.update({
          where: { id: input.couponId },
          data: {
            successCount: nextSuccess,
            failCount: nextFail,
            lastVerifiedAt: now,
            status: demote ? "demoted" : existing.status,
          },
          include: { store: true, category: true },
        }),
      ]);

      return { coupon: mapPrismaCoupon(updated), demoted: demote };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const coupon = mem.coupons.find((c) => c.id === input.couponId);
  if (!coupon) return null;

  mem.verificationLogs.push({
    id: `vlog_${Date.now()}`,
    couponId: input.couponId,
    worked: input.worked,
    failureReason: input.worked ? null : (input.failureReason ?? null),
    createdAt: now.toISOString(),
  });

  if (input.worked) coupon.successCount += 1;
  else coupon.failCount += 1;

  coupon.totalVotes = coupon.successCount + coupon.failCount;
  coupon.successRate = computeSuccessRate(coupon.successCount, coupon.failCount);
  coupon.lastVerifiedAt = now.toISOString();

  const demoted = shouldAutoDemote(coupon.successCount, coupon.failCount);
  if (demoted) coupon.status = "demoted";

  return { coupon: { ...coupon }, demoted };
}

export interface SubmitCouponInput {
  storeName: string;
  storeUrl?: string;
  categorySlug: string;
  region: Region;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue?: number | null;
  maxDiscount?: number | null;
  minSpend?: number | null;
  endDate?: string | null;
  terms?: string | null;
}

export async function submitUserCoupon(input: SubmitCouponInput): Promise<{
  id: string;
  code: string;
  status: "active";
  storeName: string;
  storeSlug: string;
}> {
  const normalized = normalizeCode(input.code);
  const cleanCode = input.code.trim().toUpperCase();
  const domain = input.storeUrl
    ? (() => {
        try {
          return new URL(input.storeUrl).hostname.toLowerCase().replace(/^www\./, "");
        } catch {
          return `${input.storeName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;
        }
      })()
    : `${input.storeName.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;

  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const store = await prisma.store.upsert({
        where: { domain },
        update: {},
        create: {
          name: input.storeName.trim(),
          slug: slugifyStore(input.storeName),
          domain,
          region: input.region,
          storeUrl: input.storeUrl?.trim() || `https://${domain}`,
        },
      });

      const category = await prisma.category.findUnique({
        where: { slug: slugifyCategory(input.categorySlug) },
      });

      const saved = await prisma.coupon.upsert({
        where: {
          coupons_store_normalized_code_key: {
            storeId: store.id,
            normalizedCode: normalized,
          },
        },
        update: {
          title: input.title.trim(),
          terms: input.terms?.trim() || null,
          endDate: input.endDate ? new Date(input.endDate) : null,
          isOngoing: !input.endDate,
          status: "active",
          fetchedAt: new Date(),
        },
        create: {
          storeId: store.id,
          categoryId: category?.id ?? null,
          code: cleanCode,
          normalizedCode: normalized,
          offerType: "code",
          title: input.title.trim(),
          terms: input.terms?.trim() || null,
          discountType: input.discountType,
          discountValue: input.discountValue ?? null,
          maxDiscount: input.maxDiscount ?? null,
          minSpend: input.minSpend ?? null,
          region: input.region,
          url: input.storeUrl?.trim() || store.storeUrl,
          sourceName: "manual",
          endDate: input.endDate ? new Date(input.endDate) : null,
          isOngoing: !input.endDate,
          status: "active",
          successCount: 1,
          failCount: 0,
          lastVerifiedAt: new Date(),
        },
      });

      return {
        id: saved.id,
        code: saved.code,
        status: "active",
        storeName: store.name,
        storeSlug: store.slug,
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  let store = mem.stores.find(
    (s) =>
      s.domain.toLowerCase() === domain ||
      s.name.toLowerCase() === input.storeName.trim().toLowerCase()
  );
  if (!store) {
    store = {
      id: `store_${mem.stores.length + 1}`,
      name: input.storeName.trim(),
      slug: slugifyStore(input.storeName),
      domain,
      region: input.region,
      category: mapCouponCatToStoreCat(input.categorySlug),
      logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      storeUrl: input.storeUrl?.trim() || `https://${domain}`,
      cashbackPortals: [],
      stackingNote: null,
      discountTip: null,
      lastExternalFetchAt: null,
    };
    mem.stores.push(store);
  }

  const existing = mem.coupons.find(
    (c) => c.storeId === store.id && c.normalizedCode === normalized
  );
  if (existing) {
    existing.status = "active";
    existing.title = input.title.trim();
    return {
      id: existing.id,
      code: existing.code,
      status: "active",
      storeName: store.name,
      storeSlug: store.slug,
    };
  }

  const category =
    mem.categories.find((c) => c.slug === slugifyCategory(input.categorySlug)) ?? null;
  const id = `cpn_manual_${Date.now()}`;
  mem.coupons.unshift({
    id,
    storeId: store.id,
    categoryId: category?.id ?? null,
    code: cleanCode,
    normalizedCode: normalized,
    offerType: "code",
    title: input.title.trim(),
    terms: input.terms?.trim() || null,
    discountType: input.discountType,
    discountValue: input.discountValue ?? null,
    maxDiscount: input.maxDiscount ?? null,
    minSpend: input.minSpend ?? null,
    isSitewide: false,
    newUsersOnly: false,
    isAppExclusive: false,
    region: input.region,
    url: input.storeUrl?.trim() || store.storeUrl,
    productName: null,
    productUrl: null,
    productImageUrl: null,
    sourceName: "manual",
    sourceUrl: null,
    startDate: new Date().toISOString(),
    endDate: input.endDate ? new Date(input.endDate).toISOString() : null,
    isOngoing: !input.endDate,
    status: "active",
    successCount: 1,
    failCount: 0,
    successRate: 100,
    totalVotes: 1,
    lastVerifiedAt: new Date().toISOString(),
    fetchedAt: new Date().toISOString(),
    store: {
      id: store.id,
      name: store.name,
      slug: store.slug,
      domain: store.domain,
      region: store.region,
      logoUrl: store.logoUrl,
      storeUrl: store.storeUrl,
    },
    category: category
      ? { id: category.id, name: category.name, slug: category.slug }
      : null,
  });

  return {
    id,
    code: cleanCode,
    status: "active",
    storeName: store.name,
    storeSlug: store.slug,
  };
}

export async function archiveExpiredCoupons(): Promise<number> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const result = await prisma.coupon.updateMany({
        where: { status: "active", endDate: { lte: now } },
        data: { status: "expired" },
      });
      return result.count;
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const nowMs = now.getTime();
  let count = 0;
  for (const c of mem.coupons) {
    if (c.status === "active" && c.endDate && new Date(c.endDate).getTime() <= nowMs) {
      c.status = "expired";
      count++;
    }
  }
  return count;
}

export async function getLastSyncRun(): Promise<SyncRunDTO | null> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const last = await prisma.syncRun.findFirst({ orderBy: { createdAt: "desc" } });
      if (!last) return null;
      return {
        id: last.id,
        triggerType: last.triggerType as "cron" | "manual",
        itemsFetched: last.itemsFetched,
        codesAdded: last.codesAdded,
        status: last.status as "success" | "partial" | "error",
        createdAt: last.createdAt.toISOString(),
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  return mem.syncRuns[0] ?? null;
}

export function getLastSyncSummary(): SyncSummary | null {
  return getMemoryState().lastSyncSummary;
}

export async function checkManualSyncCooldown(): Promise<{
  allowed: boolean;
  retryAfterSeconds: number;
  lastSyncAt: string | null;
}> {
  const prisma = getPrismaClient();
  let lastManualAt: number | null = null;
  let lastAnyAt: string | null = null;

  if (prisma) {
    try {
      const [lastManual, lastAny] = await Promise.all([
        prisma.syncRun.findFirst({
          where: { triggerType: "manual" },
          orderBy: { createdAt: "desc" },
        }),
        prisma.syncRun.findFirst({ orderBy: { createdAt: "desc" } }),
      ]);
      lastManualAt = lastManual ? lastManual.createdAt.getTime() : null;
      lastAnyAt = lastAny ? lastAny.createdAt.toISOString() : null;
    } catch {
      // fall through
    }
  } else {
    const mem = getMemoryState();
    const lastManual = mem.syncRuns.find((r) => r.triggerType === "manual");
    lastManualAt = lastManual ? new Date(lastManual.createdAt).getTime() : null;
    lastAnyAt = mem.syncRuns[0]?.createdAt ?? null;
  }

  if (lastManualAt !== null) {
    const elapsed = Date.now() - lastManualAt;
    if (elapsed < MANUAL_COOLDOWN_MS) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((MANUAL_COOLDOWN_MS - elapsed) / 1000),
        lastSyncAt: lastAnyAt,
      };
    }
  }

  return { allowed: true, retryAfterSeconds: 0, lastSyncAt: lastAnyAt };
}

async function filterUnseenGuids(items: RawFeedItem[]): Promise<RawFeedItem[]> {
  if (items.length === 0) return [];
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const guids = items.map((i) => i.sourceGuid);
      const existing = await prisma.syncItem.findMany({
        where: { sourceGuid: { in: guids } },
        select: { sourceGuid: true },
      });
      const seen = new Set(existing.map((e) => e.sourceGuid));
      return items.filter((i) => !seen.has(i.sourceGuid));
    } catch {
      // fall back to memory
    }
  }

  const mem = getMemoryState();
  return items.filter((i) => !mem.syncItems.has(i.sourceGuid));
}

async function markGuidsProcessed(items: RawFeedItem[]): Promise<void> {
  if (items.length === 0) return;
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      await prisma.syncItem.createMany({
        data: items.map((i) => ({
          sourceGuid: i.sourceGuid,
          sourceName: i.sourceName,
        })),
        skipDuplicates: true,
      });
      return;
    } catch {
      // fall back to memory
    }
  }

  const mem = getMemoryState();
  for (const i of items) mem.syncItems.add(i.sourceGuid);
}

/**
 * Multi-source sync pipeline:
 * 1. Fetches RedFlagDeals (JSON -> RSS fallback), DealNews + Extra RSS, and YouTube (if API key set).
 * 2. Deduplicates against sync_items so posts/videos are never parsed twice.
 * 3. Runs 2-stage Regex + Free LLM extractor.
 * 4. Upserts deduplicated coupons on (store_id, normalized_code) & archives expired codes.
 * 5. Logs the run in sync_runs (also keeps Supabase Free active!).
 */
export async function runMultiSourceSync(
  triggerType: "cron" | "manual"
): Promise<SyncSummary> {
  const providers = [
    new RedFlagDealsProvider(),
    new AmazonDropsProvider(),
    new SlickdealsProvider(),
    new SmartCanucksProvider(),
    new DealNewsRssProvider(),
    new YouTubeCreatorProvider(),
  ];

  const sourceSummaries: SyncSummary["sources"] = [];
  let totalFetched = 0;
  let totalAdded = 0;
  let totalUpdated = 0;
  let hadError = false;
  const newlyExtractedOffers: ExtractedOffer[] = [];

  for (const provider of providers) {
    try {
      const result = await provider.fetch();
      const rawItems = result.rawItems ?? [];
      const directOffers = result.offers ?? [];
      let extracted: ExtractedOffer[] = [];
      let fetchedCount = 0;

      if (directOffers.length > 0) {
        // Pre-parsed structured feeds (e.g., CamelCamelCamel Amazon.ca drops) — 0 LLM tokens
        fetchedCount += directOffers.length;
        extracted = [...directOffers];
      }

      if (rawItems.length > 0) {
        fetchedCount += rawItems.length;
        const unseenItems = await filterUnseenGuids(rawItems);
        if (unseenItems.length > 0) {
          const fromRaw = await extractOffersFromFeedItems(unseenItems);
          extracted.push(...fromRaw);
          await markGuidsProcessed(unseenItems);
        }
      }

      const { added, updated } =
        extracted.length > 0
          ? await upsertExtractedOffers(extracted)
          : { added: 0, updated: 0 };

      if (added > 0) {
        newlyExtractedOffers.push(...extracted);
      }

      totalFetched += fetchedCount;
      totalAdded += added;
      totalUpdated += updated;
      sourceSummaries.push({
        name: provider.name,
        fetched: fetchedCount,
        added,
      });
    } catch (err) {
      hadError = true;
      sourceSummaries.push({
        name: provider.name,
        fetched: 0,
        added: 0,
        error: err instanceof Error ? err.message : "Fetch failed",
      });
    }
  }

  // Match newly inserted coupons against active keyword watchlists (case-insensitive)
  const activeWatchlists = await listWatchlists();
  const watchlistMatches: SyncSummary["watchlistMatches"] = [];
  for (const wl of activeWatchlists) {
    const kw = wl.keyword.toLowerCase();
    for (const offer of newlyExtractedOffers) {
      const hay = `${offer.store_name} ${offer.title} ${offer.product_name ?? ""} ${offer.code}`.toLowerCase();
      if (hay.includes(kw)) {
        watchlistMatches.push({
          keyword: wl.keyword,
          couponCode: offer.code,
          title: `${offer.store_name}: ${offer.title}`,
        });
      }
    }
  }

  // Check up to 5 active price_watches against free Flipp local flyer searches
  const priceDropHits: NonNullable<SyncSummary["priceDropHits"]> = [];
  const activeWatches = (await listPriceWatches()).slice(0, 5);
  if (activeWatches.length > 0) {
    const { searchLocalFlyers } = await import("../providers/flipp");
    for (const watch of activeWatches) {
      try {
        const postal = watch.region === "US" ? "10001" : "M5V3A8";
        const flyerRes = await searchLocalFlyers({
          postalCode: postal,
          query: watch.query,
        });
        const lowest = flyerRes.items
          .filter((i) => typeof i.currentPrice === "number")
          .sort((a, b) => (a.currentPrice ?? 999999) - (b.currentPrice ?? 999999))[0];

        if (lowest && lowest.currentPrice !== null) {
          await updatePriceWatchCheck(watch.id, lowest.currentPrice);
          if (lowest.currentPrice <= watch.targetPrice) {
            priceDropHits.push({
              watchId: watch.id,
              productName: watch.productName,
              targetPrice: watch.targetPrice,
              foundPrice: lowest.currentPrice,
              merchant: lowest.merchant,
            });
          }
        }
      } catch {
        // Never block sync on individual watch check
      }
    }
  }

  const archivedExpired = await archiveExpiredCoupons();
  const now = new Date();
  const runStatus = hadError ? "partial" : "success";

  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.syncRun.create({
        data: {
          triggerType,
          itemsFetched: totalFetched,
          codesAdded: totalAdded,
          status: runStatus,
        },
      });
    } catch {
      // fall back to memory
    }
  } else {
    const mem = getMemoryState();
    mem.syncRuns.unshift({
      id: `sync_${Date.now()}`,
      triggerType,
      itemsFetched: totalFetched,
      codesAdded: totalAdded,
      status: runStatus,
      createdAt: now.toISOString(),
    });
  }

  const summary: SyncSummary = {
    triggerType,
    itemsFetched: totalFetched,
    codesAdded: totalAdded,
    codesUpdated: totalUpdated,
    archivedExpired,
    watchlistMatches,
    priceDropHits,
    sources: sourceSummaries,
    lastSyncAt: now.toISOString(),
  };

  getMemoryState().lastSyncSummary = summary;
  return summary;
}

export async function listWatchlists(): Promise<WatchlistDTO[]> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const rows = await prisma.watchlist.findMany({ orderBy: { createdAt: "desc" } });
      return rows.map((r) => ({
        id: r.id,
        keyword: r.keyword,
        region: normalizeRegion(r.region),
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fall back to memory
    }
  }
  return [...getMemoryState().watchlists];
}

export async function addWatchlist(
  keyword: string,
  region: Region = "Global"
): Promise<WatchlistDTO> {
  const clean = keyword.trim();
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const existing = await prisma.watchlist.findFirst({
        where: { keyword: { equals: clean, mode: "insensitive" } },
      });
      if (existing) {
        return {
          id: existing.id,
          keyword: existing.keyword,
          region: normalizeRegion(existing.region),
          createdAt: existing.createdAt.toISOString(),
        };
      }
      const created = await prisma.watchlist.create({
        data: { keyword: clean, region },
      });
      return {
        id: created.id,
        keyword: created.keyword,
        region: normalizeRegion(created.region),
        createdAt: created.createdAt.toISOString(),
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const existing = mem.watchlists.find(
    (w) => w.keyword.toLowerCase() === clean.toLowerCase()
  );
  if (existing) return existing;

  const entry: WatchlistDTO = {
    id: `wl_${Date.now()}`,
    keyword: clean,
    region,
    createdAt: new Date().toISOString(),
  };
  mem.watchlists.unshift(entry);
  return entry;
}

export async function removeWatchlist(id: string): Promise<boolean> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.watchlist.delete({ where: { id } });
      return true;
    } catch {
      // Fall back to memory
    }
  }
  const mem = getMemoryState();
  const before = mem.watchlists.length;
  mem.watchlists = mem.watchlists.filter((w) => w.id !== id);
  return mem.watchlists.length < before;
}

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  couponId?: string | null;
  notifyAt?: string | null;
  isWatchlistSubscriber?: boolean;
}): Promise<{ id: string; notifyAt: string | null }> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      if (input.couponId) {
        const sub = await prisma.pushSubscription.upsert({
          where: {
            push_sub_endpoint_coupon_key: {
              endpoint: input.endpoint,
              couponId: input.couponId,
            },
          },
          update: {
            p256dh: input.p256dh,
            auth: input.auth,
            notifyAt: input.notifyAt ? new Date(input.notifyAt) : null,
            isWatchlistSubscriber: Boolean(input.isWatchlistSubscriber),
            sentAt: null,
          },
          create: {
            endpoint: input.endpoint,
            p256dh: input.p256dh,
            auth: input.auth,
            couponId: input.couponId,
            notifyAt: input.notifyAt ? new Date(input.notifyAt) : null,
            isWatchlistSubscriber: Boolean(input.isWatchlistSubscriber),
          },
        });
        return { id: sub.id, notifyAt: sub.notifyAt ? sub.notifyAt.toISOString() : null };
      }

      const created = await prisma.pushSubscription.create({
        data: {
          endpoint: input.endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          couponId: null,
          notifyAt: null,
          isWatchlistSubscriber: true,
        },
      });
      return { id: created.id, notifyAt: null };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const id = `push_${Date.now()}`;
  mem.pushSubscriptions.push({
    id,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    couponId: input.couponId ?? null,
    notifyAt: input.notifyAt ?? null,
    sentAt: null,
    isWatchlistSubscriber: Boolean(input.isWatchlistSubscriber),
  });
  return { id, notifyAt: input.notifyAt ?? null };
}

export async function getCachedProductSearch(queryKey: string): Promise<{
  provider: "serpapi" | "serper" | "demo";
  resultsJson: string;
  expiresAt: string;
} | null> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const row = await prisma.productSearchCache.findUnique({
        where: { queryKey },
      });
      if (row && row.expiresAt.getTime() > now.getTime()) {
        return {
          provider: row.provider as "serpapi" | "serper" | "demo",
          resultsJson: row.resultsJson,
          expiresAt: row.expiresAt.toISOString(),
        };
      }
      return null;
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const entry = mem.productSearchCache.get(queryKey);
  if (entry && entry.expiresAt > now.getTime()) {
    return {
      provider: entry.provider as "serpapi" | "serper" | "demo",
      resultsJson: entry.resultsJson,
      expiresAt: new Date(entry.expiresAt).toISOString(),
    };
  }
  return null;
}

export async function setCachedProductSearch(input: {
  queryKey: string;
  region: Region;
  provider: "serpapi" | "serper" | "demo";
  resultsJson: string;
  ttlHours?: number;
}): Promise<string> {
  const expiresAt = new Date(Date.now() + (input.ttlHours ?? 6) * 60 * 60 * 1000);
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      await prisma.productSearchCache.upsert({
        where: { queryKey: input.queryKey },
        update: {
          region: input.region,
          provider: input.provider,
          resultsJson: input.resultsJson,
          expiresAt,
        },
        create: {
          queryKey: input.queryKey,
          region: input.region,
          provider: input.provider,
          resultsJson: input.resultsJson,
          expiresAt,
        },
      });
      return expiresAt.toISOString();
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  mem.productSearchCache.set(input.queryKey, {
    provider: input.provider,
    resultsJson: input.resultsJson,
    expiresAt: expiresAt.getTime(),
  });
  return expiresAt.toISOString();
}

export async function getCachedFlyer(
  postalCode: string,
  cacheKey: string
): Promise<string | null> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const row = await prisma.flyerCache.findUnique({
        where: {
          flyer_cache_postal_key: { postalCode, cacheKey },
        },
      });
      if (row && row.expiresAt.getTime() > now.getTime()) {
        return row.resultsJson;
      }
      return null;
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const entry = mem.flyerCache.get(`${postalCode}:${cacheKey}`);
  if (entry && entry.expiresAt > now.getTime()) {
    return entry.resultsJson;
  }
  return null;
}

export async function setCachedFlyer(input: {
  postalCode: string;
  cacheKey: string;
  resultsJson: string;
  ttlHours: number;
}): Promise<void> {
  const expiresAt = new Date(Date.now() + input.ttlHours * 60 * 60 * 1000);
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      await prisma.flyerCache.upsert({
        where: {
          flyer_cache_postal_key: {
            postalCode: input.postalCode,
            cacheKey: input.cacheKey,
          },
        },
        update: {
          resultsJson: input.resultsJson,
          expiresAt,
        },
        create: {
          postalCode: input.postalCode,
          cacheKey: input.cacheKey,
          resultsJson: input.resultsJson,
          expiresAt,
        },
      });
      return;
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  mem.flyerCache.set(`${input.postalCode}:${input.cacheKey}`, {
    resultsJson: input.resultsJson,
    expiresAt: expiresAt.getTime(),
  });
}

export async function listPriceWatches(): Promise<PriceWatchDTO[]> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const rows = await prisma.priceWatch.findMany({
        orderBy: { createdAt: "desc" },
      });
      return rows.map((r) => ({
        id: r.id,
        productName: r.productName,
        query: r.query,
        productUrl: r.productUrl,
        targetPrice: r.targetPrice,
        lastSeenPrice: r.lastSeenPrice,
        region: normalizeRegion(r.region),
        lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fall back to memory
    }
  }
  return [...getMemoryState().priceWatches];
}

export async function addPriceWatch(input: {
  productName: string;
  query: string;
  productUrl?: string | null;
  targetPrice: number;
  lastSeenPrice?: number | null;
  region: Region;
}): Promise<PriceWatchDTO> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const created = await prisma.priceWatch.create({
        data: {
          productName: input.productName,
          query: input.query,
          productUrl: input.productUrl ?? null,
          targetPrice: input.targetPrice,
          lastSeenPrice: input.lastSeenPrice ?? null,
          region: input.region,
        },
      });
      return {
        id: created.id,
        productName: created.productName,
        query: created.query,
        productUrl: created.productUrl,
        targetPrice: created.targetPrice,
        lastSeenPrice: created.lastSeenPrice,
        region: normalizeRegion(created.region),
        lastCheckedAt: created.lastCheckedAt
          ? created.lastCheckedAt.toISOString()
          : null,
        createdAt: created.createdAt.toISOString(),
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const entry: PriceWatchDTO = {
    id: `pw_${Date.now()}`,
    productName: input.productName,
    query: input.query,
    productUrl: input.productUrl ?? null,
    targetPrice: input.targetPrice,
    lastSeenPrice: input.lastSeenPrice ?? null,
    region: input.region,
    lastCheckedAt: null,
    createdAt: new Date().toISOString(),
  };
  mem.priceWatches.unshift(entry);
  return entry;
}

export async function removePriceWatch(id: string): Promise<boolean> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.priceWatch.delete({ where: { id } });
      return true;
    } catch {
      // Fall back to memory
    }
  }
  const mem = getMemoryState();
  const before = mem.priceWatches.length;
  mem.priceWatches = mem.priceWatches.filter((w) => w.id !== id);
  return mem.priceWatches.length < before;
}

async function updatePriceWatchCheck(
  id: string,
  lastSeenPrice: number
): Promise<void> {
  const now = new Date();
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.priceWatch.update({
        where: { id },
        data: { lastSeenPrice, lastCheckedAt: now },
      });
      return;
    } catch {
      // fall back to memory
    }
  }
  const mem = getMemoryState();
  const target = mem.priceWatches.find((w) => w.id === id);
  if (target) {
    target.lastSeenPrice = lastSeenPrice;
    target.lastCheckedAt = now.toISOString();
  }
}

function mapCouponCatToStoreCat(cat?: string | null): StoreCategorySlug {
  const c = (cat ?? "").toLowerCase();
  if (c.includes("phone") || c.includes("telecom") || c.includes("carrier")) return "phones-tech";
  if (c.includes("cloth") || c.includes("fashion") || c.includes("shoe") || c.includes("apparel")) return "clothing";
  if (c.includes("home") || c.includes("house") || c.includes("hardware")) return "home";
  if (c.includes("grocer")) return "groceries";
  if (c.includes("food") || c.includes("delivery") || c.includes("pizza")) return "food-delivery";
  if (c.includes("beauty") || c.includes("health") || c.includes("pharm")) return "beauty";
  if (c.includes("travel") || c.includes("flight") || c.includes("hotel")) return "travel";
  if (c.includes("auto") || c.includes("car") || c.includes("tire")) return "auto";
  return "electronics";
}

/**
 * Dynamic Any-Brand / Any-Domain Store Resolution:
 * 1. Matches existing store by name, slug, or domain.
 * 2. Otherwise normalizes slug, infers domain, and upserts the store automatically.
 * 3. Immediately queries DiscountDB API + Flipp local flyers and caches any found results.
 */
export async function resolveAndDiscoverStore(input: {
  query: string;
  region?: Region;
  postalCode?: string;
}): Promise<{
  store: StoreDTO;
  slug: string;
  foundCouponsCount: number;
  foundFlyerDealsCount: number;
}> {
  const raw = input.query.trim();
  const region = input.region ?? "CA";
  const extractedDomain = raw.includes(".") ? extractRootDomain(raw) : null;
  const normalizedSlug = slugifyStore(
    extractedDomain ? extractedDomain.split(".")[0] : raw
  );

  // 1. Check if store already exists by slug, domain, or name
  const existingStores = await listStores("all");
  let matched = existingStores.find(
    (s) =>
      s.slug.toLowerCase() === normalizedSlug ||
      (extractedDomain && s.domain.toLowerCase() === extractedDomain) ||
      s.name.toLowerCase() === raw.toLowerCase()
  );

  // 2. If not found, infer domain & upsert automatically
  if (!matched) {
    const inferredDomain =
      extractedDomain ??
      `${raw.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;
    const prettyName = extractedDomain
      ? extractedDomain
          .split(".")[0]
          .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
      : raw.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
    const logoUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(inferredDomain)}&sz=128`;
    const storeUrl = `https://www.${inferredDomain}`;
    const prisma = getPrismaClient();

    if (prisma) {
      try {
        const upserted = await prisma.store.upsert({
          where: { domain: inferredDomain },
          update: {},
          create: {
            name: prettyName,
            slug: normalizedSlug || slugifyStore(inferredDomain),
            domain: inferredDomain,
            region,
            category: "electronics",
            logoUrl,
            storeUrl,
            discountTip:
              "Try first-order email signup (10–15% off), student/military portals, or check Reddit & X for recent codes.",
          },
        });
        matched = {
          id: upserted.id,
          name: upserted.name,
          slug: upserted.slug,
          domain: upserted.domain,
          region: normalizeRegion(upserted.region),
          category: (upserted.category as StoreCategorySlug) || "electronics",
          logoUrl: upserted.logoUrl,
          storeUrl: upserted.storeUrl,
          cashbackPortals: parsePortals(upserted.cashbackPortalsJson),
          stackingNote: upserted.stackingNote,
          discountTip: upserted.discountTip,
          lastExternalFetchAt: upserted.lastExternalFetchAt
            ? upserted.lastExternalFetchAt.toISOString()
            : null,
          activeCouponCount: 0,
        };
      } catch {
        // Fall back to memory
      }
    }

    if (!matched) {
      const mem = getMemoryState();
      const created: StoreDTO = {
        id: `store_dyn_${Date.now()}`,
        name: prettyName,
        slug: normalizedSlug || slugifyStore(inferredDomain),
        domain: inferredDomain,
        region,
        category: "electronics",
        logoUrl,
        storeUrl,
        cashbackPortals: [],
        stackingNote: null,
        discountTip:
          "Try first-order email signup (10–15% off), student/military portals, or check Reddit & X for recent codes.",
        lastExternalFetchAt: null,
        activeCouponCount: 0,
      };
      mem.stores.push(created);
      matched = created;
    }
  }

  // 3. Immediately query DiscountDB API + Flipp local flyers in parallel (fail silently)
  let foundCouponsCount = 0;
  let foundFlyerDealsCount = 0;
  try {
    const { searchLocalFlyers } = await import("../providers/flipp");
    const [ddbCount, flippRes] = await Promise.all([
      refreshStoreFromDiscountDb(matched.domain).catch(() => 0),
      searchLocalFlyers({
        postalCode: input.postalCode ?? (region === "US" ? "10001" : "M5V3A8"),
        query: matched.name,
      }).catch(() => ({ items: [] })),
    ]);
    foundCouponsCount = ddbCount;
    foundFlyerDealsCount = flippRes.items.length;
  } catch {
    // ignore external fetch errors
  }

  return {
    store: matched,
    slug: matched.slug,
    foundCouponsCount,
    foundFlyerDealsCount,
  };
}
