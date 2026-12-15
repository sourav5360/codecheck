import { PrismaClient } from "@prisma/client";
import { CATEGORIES_LIST } from "../src/lib/types";
import { buildSeedOffers, SEED_STORES } from "../src/lib/providers/mock-seed-adapter";
import { normalizeCode, normalizeRegion, slugifyCategory } from "../src/lib/utils";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CodeCheck PostgreSQL database...");

  // 1. Upsert categories
  const categoryMap = new Map<string, string>();
  for (const cat of CATEGORIES_LIST) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name },
      create: { name: cat.name, slug: cat.slug },
    });
    categoryMap.set(record.slug, record.id);
  }
  console.log(`Upserted ${categoryMap.size} categories.`);

  // 2. Upsert stores
  const storeMap = new Map<string, string>();
  for (const store of SEED_STORES) {
    const record = await prisma.store.upsert({
      where: { domain: store.domain },
      update: {
        name: store.name,
        region: store.region,
        logoUrl: store.logoUrl,
        storeUrl: store.storeUrl,
      },
      create: {
        name: store.name,
        domain: store.domain,
        region: store.region,
        logoUrl: store.logoUrl,
        storeUrl: store.storeUrl,
      },
    });
    storeMap.set(record.domain, record.id);
  }
  console.log(`Upserted ${storeMap.size} stores.`);

  // 3. Upsert coupons deduplicated on (store_id, normalized_code)
  const offers = buildSeedOffers();
  let inserted = 0;
  for (const offer of offers) {
    const domain = (offer.store_domain ?? `${offer.store.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`).toLowerCase();
    let storeId = storeMap.get(domain);
    if (!storeId) {
      const createdStore = await prisma.store.upsert({
        where: { domain },
        update: { name: offer.store },
        create: {
          name: offer.store,
          domain,
          region: normalizeRegion(offer.region),
          storeUrl: offer.store_url ?? `https://${domain}`,
        },
      });
      storeId = createdStore.id;
      storeMap.set(domain, storeId);
    }

    const primaryCategorySlug = slugifyCategory(offer.categories?.[0] ?? "electronics");
    const categoryId = categoryMap.get(primaryCategorySlug) ?? null;
    const normalized = normalizeCode(offer.code);

    const endDate = offer.end_date ? new Date(offer.end_date) : null;
    const isExpired = endDate ? endDate.getTime() <= Date.now() : false;
    const status =
      offer.status === "suspended"
        ? "suspended"
        : isExpired
          ? "expired"
          : "active";

    await prisma.coupon.upsert({
      where: {
        coupons_store_normalized_code_key: {
          storeId,
          normalizedCode: normalized,
        },
      },
      update: {
        code: offer.code.trim().toUpperCase(),
        title: offer.title,
        terms: offer.terms ?? null,
        discountType: offer.offer_type ?? "deal",
        discountValue: offer.discount_value ?? null,
        minSpend: offer.min_spend ?? null,
        isSitewide: Boolean(offer.is_sitewide),
        newUsersOnly: Boolean(offer.new_users_only),
        region: normalizeRegion(offer.region),
        url: offer.url ?? offer.store_url ?? null,
        sourceNetwork: offer.source_network ?? "seed",
        startDate: offer.start_date ? new Date(offer.start_date) : null,
        endDate,
        isOngoing: Boolean(offer.is_ongoing || !endDate),
        status,
        categoryId,
        fetchedAt: new Date(),
      },
      create: {
        storeId,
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
        url: offer.url ?? offer.store_url ?? null,
        sourceNetwork: offer.source_network ?? "seed",
        startDate: offer.start_date ? new Date(offer.start_date) : null,
        endDate,
        isOngoing: Boolean(offer.is_ongoing || !endDate),
        status,
        successCount: offer.success_count ?? 12,
        failCount: offer.fail_count ?? 1,
        lastVerifiedAt: offer.last_verified_at ? new Date(offer.last_verified_at) : new Date(),
        fetchedAt: new Date(),
      },
    });
    inserted++;
  }

  console.log(`Seeded ${inserted} coupons successfully.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
