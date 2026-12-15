import { PrismaClient } from "@prisma/client";
import { CATEGORIES_LIST } from "../src/lib/types";
import { buildSeedOffers } from "../src/lib/providers/mock-seed-adapter";
import { BRAND_DIRECTORY } from "../src/lib/providers/brand-directory";
import { SEED_STORE_PERKS } from "../src/lib/providers/brand-perks";
import { normalizeCode, normalizeRegion, slugifyCategory, slugifyStore } from "../src/lib/utils";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CodeCheck Supabase PostgreSQL database...");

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

  const storeMap = new Map<string, string>();
  for (const store of BRAND_DIRECTORY) {
    const record = await prisma.store.upsert({
      where: { domain: store.domain },
      update: {
        name: store.name,
        slug: store.slug,
        region: store.region,
        category: store.category,
        logoUrl: store.logoUrl,
        storeUrl: store.storeUrl,
        cashbackPortalsJson: JSON.stringify(store.cashbackPortals),
        stackingNote: store.stackingNote,
        discountTip: store.discountTip,
      },
      create: {
        name: store.name,
        slug: store.slug,
        domain: store.domain,
        region: store.region,
        category: store.category,
        logoUrl: store.logoUrl,
        storeUrl: store.storeUrl,
        cashbackPortalsJson: JSON.stringify(store.cashbackPortals),
        stackingNote: store.stackingNote,
        discountTip: store.discountTip,
      },
    });
    storeMap.set(record.domain, record.id);
  }
  console.log(`Upserted ${storeMap.size} brands from BRAND_DIRECTORY.`);

  let perkCount = 0;
  for (const perk of SEED_STORE_PERKS) {
    const storeId = storeMap.get(perk.domain);
    if (!storeId) continue;
    await prisma.storePerk.upsert({
      where: {
        store_perks_unique_key: {
          storeId,
          perkType: perk.perkType,
          provider: perk.provider,
        },
      },
      update: {
        discountSummary: perk.discountSummary,
        claimUrl: perk.claimUrl,
        stackableNote: perk.stackableNote ?? null,
        verifiedAt: new Date(),
      },
      create: {
        storeId,
        perkType: perk.perkType,
        provider: perk.provider,
        discountSummary: perk.discountSummary,
        claimUrl: perk.claimUrl,
        stackableNote: perk.stackableNote ?? null,
      },
    });
    perkCount++;
  }
  console.log(`Upserted ${perkCount} store perks.`);

  const offers = buildSeedOffers();
  let count = 0;

  for (const offer of offers) {
    const domain = offer.store_domain.toLowerCase();
    let storeId = storeMap.get(domain);
    if (!storeId) {
      const created = await prisma.store.upsert({
        where: { domain },
        update: { name: offer.store_name },
        create: {
          name: offer.store_name,
          slug: slugifyStore(offer.store_name),
          domain,
          region: normalizeRegion(offer.region),
          storeUrl: `https://${domain}`,
        },
      });
      storeId = created.id;
      storeMap.set(domain, storeId);
    }

    const catSlug = slugifyCategory(offer.category);
    const categoryId = categoryMap.get(catSlug) ?? null;
    const normalized = normalizeCode(offer.code);
    const endDate = offer.end_date ? new Date(offer.end_date) : null;
    const isExpired = endDate ? endDate.getTime() <= Date.now() : false;

    await prisma.coupon.upsert({
      where: {
        coupons_store_normalized_code_key: {
          storeId,
          normalizedCode: normalized,
        },
      },
      update: {
        code: offer.code.trim().toUpperCase(),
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
        url: offer.url ?? `https://${domain}`,
        productName: offer.product_name ?? null,
        productUrl: offer.product_url ?? null,
        productImageUrl: offer.product_image_url ?? null,
        sourceName: offer.source_name,
        sourceUrl: offer.source_url ?? null,
        endDate,
        isOngoing: !endDate,
        status: offer.status === "suspended" ? "suspended" : isExpired ? "expired" : "active",
        categoryId,
        fetchedAt: new Date(),
      },
      create: {
        storeId,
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
        url: offer.url ?? `https://${domain}`,
        productName: offer.product_name ?? null,
        productUrl: offer.product_url ?? null,
        productImageUrl: offer.product_image_url ?? null,
        sourceName: offer.source_name,
        sourceUrl: offer.source_url ?? null,
        endDate,
        isOngoing: !endDate,
        status: offer.status === "suspended" ? "suspended" : isExpired ? "expired" : "active",
        successCount: offer.success_count ?? 12,
        failCount: offer.fail_count ?? 1,
        lastVerifiedAt: offer.last_verified_at ? new Date(offer.last_verified_at) : new Date(),
        fetchedAt: new Date(),
      },
    });
    count++;
  }

  console.log(`Seeded ${count} coupons successfully.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
