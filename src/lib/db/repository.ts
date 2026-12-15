import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "./prisma";
import { buildSeedOffers, SEED_STORES } from "../providers/mock-seed-adapter";
import type { CouponProvider, CouponProviderFetchOptions } from "../providers/types";
import {
  CATEGORIES_LIST,
  type CategoryDTO,
  type CouponDTO,
  type CouponQueryParams,
  type CouponStatus,
  type DiscountType,
  type FailureReason,
  type FeedSyncOffer,
  type Region,
  type StoreDTO,
  type SyncResult,
} from "../types";
import {
  computeSuccessRate,
  inferDiscountScore,
  normalizeCode,
  normalizeRegion,
  shouldAutoDemote,
  slugifyCategory,
} from "../utils";

// ============================================================================
// In-Memory Demo Store (used automatically when DATABASE_URL is not configured)
// ============================================================================

interface MemoryState {
  categories: CategoryDTO[];
  stores: StoreDTO[];
  coupons: CouponDTO[];
  verificationLogs: Array<{
    id: string;
    couponId: string;
    worked: boolean;
    failureReason: FailureReason | null;
    createdAt: string;
  }>;
}

const globalMemory = globalThis as unknown as {
  __codecheckMemory?: MemoryState;
};

function getMemoryState(): MemoryState {
  if (globalMemory.__codecheckMemory) {
    return globalMemory.__codecheckMemory;
  }

  const categories: CategoryDTO[] = CATEGORIES_LIST.map((c, idx) => ({
    id: `cat_${idx + 1}`,
    name: c.name,
    slug: c.slug,
  }));

  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const stores: StoreDTO[] = SEED_STORES.map((s, idx) => ({
    id: `store_${idx + 1}`,
    name: s.name,
    domain: s.domain,
    region: s.region,
    logoUrl: s.logoUrl,
    storeUrl: s.storeUrl,
  }));

  const storeByDomain = new Map(stores.map((s) => [s.domain, s]));

  const seedOffers = buildSeedOffers();
  const coupons: CouponDTO[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < seedOffers.length; i++) {
    const offer = seedOffers[i];
    const domain = (
      offer.store_domain ?? `${offer.store.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`
    ).toLowerCase();

    let store = storeByDomain.get(domain);
    if (!store) {
      store = {
        id: `store_${stores.length + 1}`,
        name: offer.store,
        domain,
        region: normalizeRegion(offer.region),
        logoUrl: null,
        storeUrl: offer.store_url ?? `https://${domain}`,
      };
      stores.push(store);
      storeByDomain.set(domain, store);
    }

    const normalized = normalizeCode(offer.code);
    const dedupeKey = `${store.id}:${normalized}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const catSlug = slugifyCategory(offer.categories?.[0] ?? "electronics");
    const category = categoryBySlug.get(catSlug) ?? null;

    const successCount = offer.success_count ?? 10;
    const failCount = offer.fail_count ?? 1;
    const endDate = offer.end_date ?? null;
    const isExpired = endDate ? new Date(endDate).getTime() <= Date.now() : false;
    const status: CouponStatus =
      offer.status === "suspended"
        ? "suspended"
        : isExpired
          ? "expired"
          : "active";

    coupons.push({
      id: `cpn_${i + 1}`,
      storeId: store.id,
      categoryId: category?.id ?? null,
      code: offer.code.trim().toUpperCase(),
      normalizedCode: normalized,
      title: offer.title,
      terms: offer.terms ?? null,
      discountType: (offer.offer_type as DiscountType) ?? "deal",
      discountValue: offer.discount_value ?? null,
      minSpend: offer.min_spend ?? null,
      isSitewide: Boolean(offer.is_sitewide),
      newUsersOnly: Boolean(offer.new_users_only),
      region: normalizeRegion(offer.region),
      url: offer.url ?? store.storeUrl,
      sourceNetwork: offer.source_network ?? "seed",
      startDate: offer.start_date ?? null,
      endDate,
      isOngoing: Boolean(offer.is_ongoing || !endDate),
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

  globalMemory.__codecheckMemory = {
    categories,
    stores,
    coupons,
    verificationLogs: [],
  };

  return globalMemory.__codecheckMemory;
}

// ============================================================================
// Prisma DTO Mapper
// ============================================================================

type PrismaCouponWithRelations = Prisma.CouponGetPayload<{
  include: { store: true; category: true };
}>;

function mapPrismaCoupon(row: PrismaCouponWithRelations): CouponDTO {
  const successRate = computeSuccessRate(row.successCount, row.failCount);
  return {
    id: row.id,
    storeId: row.storeId,
    categoryId: row.categoryId,
    code: row.code,
    normalizedCode: row.normalizedCode,
    title: row.title,
    terms: row.terms,
    discountType: row.discountType as DiscountType,
    discountValue: row.discountValue,
    minSpend: row.minSpend,
    isSitewide: row.isSitewide,
    newUsersOnly: row.newUsersOnly,
    region: normalizeRegion(row.region),
    url: row.url,
    sourceNetwork: row.sourceNetwork,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    endDate: row.endDate ? row.endDate.toISOString() : null,
    isOngoing: row.isOngoing,
    status: row.status as CouponStatus,
    successCount: row.successCount,
    failCount: row.failCount,
    successRate,
    totalVotes: row.successCount + row.failCount,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    fetchedAt: row.fetchedAt.toISOString(),
    store: {
      id: row.store.id,
      name: row.store.name,
      domain: row.store.domain,
      region: normalizeRegion(row.store.region),
      logoUrl: row.store.logoUrl,
      storeUrl: row.store.storeUrl,
    },
    category: row.category
      ? {
          id: row.category.id,
          name: row.category.name,
          slug: row.category.slug,
        }
      : null,
  };
}

function sortCoupons(items: CouponDTO[], sort: CouponQueryParams["sort"] = "best_verified"): CouponDTO[] {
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
        const aTime = a.endDate && !a.isOngoing ? new Date(a.endDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.endDate && !b.isOngoing ? new Date(b.endDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
    case "newest":
      return copy.sort((a, b) => {
        const aTime = new Date(a.startDate ?? a.fetchedAt).getTime();
        const bTime = new Date(b.startDate ?? b.fetchedAt).getTime();
        return bTime - aTime;
      });
    case "best_verified":
    default:
      return copy.sort((a, b) => {
        // Weighted confidence: success rate + log(votes) + recency
        const scoreA = a.successRate + Math.min(15, Math.log2(a.totalVotes + 1) * 3);
        const scoreB = b.successRate + Math.min(15, Math.log2(b.totalVotes + 1) * 3);
        if (Math.abs(scoreB - scoreA) > 0.5) return scoreB - scoreA;
        const aTime = a.lastVerifiedAt ? new Date(a.lastVerifiedAt).getTime() : 0;
        const bTime = b.lastVerifiedAt ? new Date(b.lastVerifiedAt).getTime() : 0;
        return bTime - aTime;
      });
  }
}

// ============================================================================
// Public Repository Operations
// ============================================================================

export async function listCategories(): Promise<CategoryDTO[]> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      const rows = await prisma.category.findMany({ orderBy: { name: "asc" } });
      if (rows.length > 0) return rows;
    } catch {
      // Fall back to memory if DB is unreachable
    }
  }
  return getMemoryState().categories;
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

      // Auto-exclude expired codes from active feeds: end_date IS NULL OR end_date > NOW()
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

      if (params.storeId) {
        where.storeId = params.storeId;
      }

      if (params.storeDomain) {
        where.store = { domain: params.storeDomain.toLowerCase() };
      }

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
      // Fall back to in-memory store if PostgreSQL is unreachable
    }
  }

  // In-memory query (mirrors PostgreSQL query semantics identically)
  const mem = getMemoryState();
  const nowMs = now.getTime();
  const in48hMs = in48h.getTime();
  const q = params.q?.trim().toLowerCase() ?? "";

  const filtered = mem.coupons.filter((c) => {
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
    if (params.storeDomain && c.store.domain.toLowerCase() !== params.storeDomain.toLowerCase()) {
      return false;
    }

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
        domain: s.domain,
        region: normalizeRegion(s.region),
        logoUrl: s.logoUrl,
        storeUrl: s.storeUrl,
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
        if (c.storeId !== s.id || c.status !== "active") return false;
        return !c.endDate || new Date(c.endDate).getTime() > nowMs;
      }).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getStoreWithCoupons(domain: string): Promise<{
  store: StoreDTO;
  activeCoupons: CouponDTO[];
  recentlyExpiredCoupons: CouponDTO[];
} | null> {
  const normalizedDomain = domain.toLowerCase().trim();
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const store = await prisma.store.findUnique({
        where: { domain: normalizedDomain },
        include: {
          coupons: {
            where: { status: { in: ["active", "expired"] } },
            include: { store: true, category: true },
          },
        },
      });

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
          domain: store.domain,
          region: normalizeRegion(store.region),
          logoUrl: store.logoUrl,
          storeUrl: store.storeUrl,
          activeCouponCount: activeCoupons.length,
        },
        activeCoupons,
        recentlyExpiredCoupons,
      };
    } catch {
      // Fall back to memory
    }
  }

  const mem = getMemoryState();
  const store = mem.stores.find((s) => s.domain.toLowerCase() === normalizedDomain);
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
  };
}

export async function recordVerification(input: {
  couponId: string;
  worked: boolean;
  failureReason?: FailureReason | null;
}): Promise<{
  coupon: CouponDTO;
  demoted: boolean;
} | null> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const existing = await prisma.coupon.findUnique({
        where: { id: input.couponId },
      });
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
    id: `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    couponId: input.couponId,
    worked: input.worked,
    failureReason: input.worked ? null : (input.failureReason ?? null),
    createdAt: now.toISOString(),
  });

  if (input.worked) {
    coupon.successCount += 1;
  } else {
    coupon.failCount += 1;
  }
  coupon.totalVotes = coupon.successCount + coupon.failCount;
  coupon.successRate = computeSuccessRate(coupon.successCount, coupon.failCount);
  coupon.lastVerifiedAt = now.toISOString();

  const demoted = shouldAutoDemote(coupon.successCount, coupon.failCount);
  if (demoted) {
    coupon.status = "demoted";
  }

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
  minSpend?: number | null;
  endDate?: string | null;
  terms?: string | null;
}

export async function submitUserCoupon(input: SubmitCouponInput): Promise<{
  id: string;
  code: string;
  status: "pending";
  storeName: string;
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
          domain,
          region: input.region,
          storeUrl: input.storeUrl?.trim() || `https://${domain}`,
        },
      });

      const category = await prisma.category.findUnique({
        where: { slug: slugifyCategory(input.categorySlug) },
      });

      const existing = await prisma.coupon.findUnique({
        where: {
          coupons_store_normalized_code_key: {
            storeId: store.id,
            normalizedCode: normalized,
          },
        },
      });

      if (existing) {
        return {
          id: existing.id,
          code: existing.code,
          status: "pending",
          storeName: store.name,
        };
      }

      const created = await prisma.coupon.create({
        data: {
          storeId: store.id,
          categoryId: category?.id ?? null,
          code: cleanCode,
          normalizedCode: normalized,
          title: input.title.trim(),
          terms: input.terms?.trim() || null,
          discountType: input.discountType,
          discountValue: input.discountValue ?? null,
          minSpend: input.minSpend ?? null,
          region: input.region,
          url: input.storeUrl?.trim() || store.storeUrl,
          sourceNetwork: "community",
          endDate: input.endDate ? new Date(input.endDate) : null,
          isOngoing: !input.endDate,
          status: "pending",
        },
      });

      return {
        id: created.id,
        code: created.code,
        status: "pending",
        storeName: store.name,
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
      domain,
      region: input.region,
      logoUrl: null,
      storeUrl: input.storeUrl?.trim() || `https://${domain}`,
    };
    mem.stores.push(store);
  }

  const existing = mem.coupons.find(
    (c) => c.storeId === store.id && c.normalizedCode === normalized
  );
  if (existing) {
    return {
      id: existing.id,
      code: existing.code,
      status: "pending",
      storeName: store.name,
    };
  }

  const category = mem.categories.find(
    (c) => c.slug === slugifyCategory(input.categorySlug)
  ) ?? null;

  const id = `cpn_sub_${Date.now()}`;
  mem.coupons.push({
    id,
    storeId: store.id,
    categoryId: category?.id ?? null,
    code: cleanCode,
    normalizedCode: normalized,
    title: input.title.trim(),
    terms: input.terms?.trim() || null,
    discountType: input.discountType,
    discountValue: input.discountValue ?? null,
    minSpend: input.minSpend ?? null,
    isSitewide: false,
    newUsersOnly: false,
    region: input.region,
    url: input.storeUrl?.trim() || store.storeUrl,
    sourceNetwork: "community",
    startDate: new Date().toISOString(),
    endDate: input.endDate ? new Date(input.endDate).toISOString() : null,
    isOngoing: !input.endDate,
    status: "pending",
    successCount: 0,
    failCount: 0,
    successRate: 100,
    totalVotes: 0,
    lastVerifiedAt: null,
    fetchedAt: new Date().toISOString(),
    store: {
      id: store.id,
      name: store.name,
      domain: store.domain,
      region: store.region,
      logoUrl: store.logoUrl,
      storeUrl: store.storeUrl,
    },
    category: category
      ? { id: category.id, name: category.name, slug: category.slug }
      : null,
  });

  return { id, code: cleanCode, status: "pending", storeName: store.name };
}

export async function archiveExpiredCoupons(): Promise<number> {
  const now = new Date();
  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const result = await prisma.coupon.updateMany({
        where: {
          status: "active",
          endDate: { lte: now },
        },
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

export async function syncOffers(
  offers: FeedSyncOffer[],
  providerName: string
): Promise<SyncResult> {
  const now = new Date();
  let inserted = 0;
  let updated = 0;
  let suspended = 0;
  let skipped = 0;

  const prisma = getPrismaClient();

  if (prisma) {
    try {
      const categories = await prisma.category.findMany();
      const catMap = new Map(categories.map((c) => [c.slug, c.id]));

      for (const offer of offers) {
        if (!offer.code || !offer.store) {
          skipped++;
          continue;
        }

        const domain = (
          offer.store_domain ?? `${offer.store.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`
        ).toLowerCase();

        const store = await prisma.store.upsert({
          where: { domain },
          update: { name: offer.store },
          create: {
            name: offer.store,
            domain,
            region: normalizeRegion(offer.region),
            storeUrl: offer.store_url ?? `https://${domain}`,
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

        // Immediately remove/suspend offers marked suspended by provider
        if (offer.status === "suspended") {
          if (existing) {
            await prisma.coupon.update({
              where: { id: existing.id },
              data: { status: "suspended", fetchedAt: now },
            });
            suspended++;
          } else {
            skipped++;
          }
          continue;
        }

        const endDate = offer.end_date ? new Date(offer.end_date) : null;
        const isExpired = endDate ? endDate.getTime() <= now.getTime() : false;
        const catSlug = slugifyCategory(offer.categories?.[0] ?? "electronics");
        const categoryId = catMap.get(catSlug) ?? null;

        if (existing) {
          await prisma.coupon.update({
            where: { id: existing.id },
            data: {
              title: offer.title,
              terms: offer.terms ?? existing.terms,
              discountType: offer.offer_type ?? existing.discountType,
              discountValue: offer.discount_value ?? existing.discountValue,
              minSpend: offer.min_spend ?? existing.minSpend,
              isSitewide: offer.is_sitewide ?? existing.isSitewide,
              newUsersOnly: offer.new_users_only ?? existing.newUsersOnly,
              region: normalizeRegion(offer.region ?? existing.region),
              url: offer.url ?? existing.url,
              endDate,
              isOngoing: Boolean(offer.is_ongoing || !endDate),
              status: isExpired ? "expired" : "active",
              categoryId: categoryId ?? existing.categoryId,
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
              title: offer.title,
              terms: offer.terms ?? null,
              discountType: offer.offer_type ?? "deal",
              discountValue: offer.discount_value ?? null,
              minSpend: offer.min_spend ?? null,
              isSitewide: Boolean(offer.is_sitewide),
              newUsersOnly: Boolean(offer.new_users_only),
              region: normalizeRegion(offer.region),
              url: offer.url ?? store.storeUrl,
              sourceNetwork: offer.source_network ?? providerName,
              startDate: offer.start_date ? new Date(offer.start_date) : now,
              endDate,
              isOngoing: Boolean(offer.is_ongoing || !endDate),
              status: isExpired ? "expired" : "active",
              successCount: offer.success_count ?? 1,
              failCount: offer.fail_count ?? 0,
              lastVerifiedAt: now,
              fetchedAt: now,
            },
          });
          inserted++;
        }
      }

      const archivedExpired = await archiveExpiredCoupons();
      return {
        provider: providerName,
        fetched: offers.length,
        inserted,
        updated,
        suspended,
        archivedExpired,
        skipped,
        syncedAt: now.toISOString(),
      };
    } catch {
      // Fall back to memory
    }
  }

  // In-memory sync
  const mem = getMemoryState();
  for (const offer of offers) {
    if (!offer.code || !offer.store) {
      skipped++;
      continue;
    }

    const domain = (
      offer.store_domain ?? `${offer.store.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`
    ).toLowerCase();

    let store = mem.stores.find((s) => s.domain === domain);
    if (!store) {
      store = {
        id: `store_${mem.stores.length + 1}`,
        name: offer.store,
        domain,
        region: normalizeRegion(offer.region),
        logoUrl: null,
        storeUrl: offer.store_url ?? `https://${domain}`,
      };
      mem.stores.push(store);
    }

    const normalized = normalizeCode(offer.code);
    const existing = mem.coupons.find(
      (c) => c.storeId === store.id && c.normalizedCode === normalized
    );

    if (offer.status === "suspended") {
      if (existing) {
        existing.status = "suspended";
        existing.fetchedAt = now.toISOString();
        suspended++;
      } else {
        skipped++;
      }
      continue;
    }

    const endDate = offer.end_date ?? null;
    const isExpired = endDate ? new Date(endDate).getTime() <= now.getTime() : false;
    const catSlug = slugifyCategory(offer.categories?.[0] ?? "electronics");
    const category = mem.categories.find((c) => c.slug === catSlug) ?? null;

    if (existing) {
      existing.title = offer.title;
      existing.terms = offer.terms ?? existing.terms;
      existing.endDate = endDate;
      existing.isOngoing = Boolean(offer.is_ongoing || !endDate);
      existing.status = isExpired ? "expired" : "active";
      existing.fetchedAt = now.toISOString();
      updated++;
    } else {
      mem.coupons.push({
        id: `cpn_sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        storeId: store.id,
        categoryId: category?.id ?? null,
        code: offer.code.trim().toUpperCase(),
        normalizedCode: normalized,
        title: offer.title,
        terms: offer.terms ?? null,
        discountType: (offer.offer_type as DiscountType) ?? "deal",
        discountValue: offer.discount_value ?? null,
        minSpend: offer.min_spend ?? null,
        isSitewide: Boolean(offer.is_sitewide),
        newUsersOnly: Boolean(offer.new_users_only),
        region: normalizeRegion(offer.region),
        url: offer.url ?? store.storeUrl,
        sourceNetwork: offer.source_network ?? providerName,
        startDate: offer.start_date ?? now.toISOString(),
        endDate,
        isOngoing: Boolean(offer.is_ongoing || !endDate),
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
          domain: store.domain,
          region: store.region,
          logoUrl: store.logoUrl,
          storeUrl: store.storeUrl,
        },
        category: category
          ? { id: category.id, name: category.name, slug: category.slug }
          : null,
      });
      inserted++;
    }
  }

  const archivedExpired = await archiveExpiredCoupons();
  return {
    provider: providerName,
    fetched: offers.length,
    inserted,
    updated,
    suspended,
    archivedExpired,
    skipped,
    syncedAt: now.toISOString(),
  };
}

export async function syncFromProvider(
  provider: CouponProvider,
  options?: CouponProviderFetchOptions
): Promise<SyncResult> {
  const offers = await provider.fetchOffers(options);
  return syncOffers(offers, provider.name);
}
