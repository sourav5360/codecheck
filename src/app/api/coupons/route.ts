import { NextRequest, NextResponse } from "next/server";
import { listCoupons, refreshStoreFromDiscountDb } from "@/lib/db/repository";
import type { Region, SortOption } from "@/lib/types";
import { extractRootDomain } from "@/lib/utils";

export const dynamic = "force-dynamic";

const VALID_SORTS = new Set<SortOption>([
  "best_verified",
  "highest_discount",
  "expiring_soonest",
  "newest",
]);

const VALID_REGIONS = new Set<Region | "all">(["CA", "US", "Global", "all"]);

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const q = sp.get("q") ?? undefined;
    const rawRegion = (sp.get("region") ?? "Global") as Region | "all";
    const region = VALID_REGIONS.has(rawRegion) ? rawRegion : "Global";
    const category = sp.get("category") ?? undefined;
    const storeId = sp.get("storeId") ?? undefined;
    const storeSlug = sp.get("storeSlug") ?? undefined;
    const storeDomain = sp.get("storeDomain") ?? undefined;
    const rawOfferMode = sp.get("offerMode");
    const offerMode =
      rawOfferMode === "codes" || rawOfferMode === "amazon_drops" || rawOfferMode === "all"
        ? rawOfferMode
        : undefined;
    const codesOnlyParam = sp.get("codesOnly");
    const codesOnly =
      offerMode === "codes"
        ? true
        : offerMode === "all" || offerMode === "amazon_drops"
          ? false
          : codesOnlyParam === "true" || codesOnlyParam === "1";
    const rawSort = (sp.get("sort") ?? "best_verified") as SortOption;
    const sort = VALID_SORTS.has(rawSort) ? rawSort : "best_verified";
    const expiring48h = sp.get("expiring48h") === "true" || sp.get("expiring48h") === "1";
    const includeExpired = sp.get("includeExpired") === "true";
    const limitParam = sp.get("limit");
    const limit = limitParam
      ? Math.min(200, Math.max(1, Number.parseInt(limitParam, 10) || 100))
      : 150;

    // On-demand DiscountDB fetch when user searches a specific domain (cached 6h)
    if (q && q.includes(".")) {
      const domain = extractRootDomain(q);
      if (domain) {
        await refreshStoreFromDiscountDb(domain);
      }
    }

    const coupons = await listCoupons({
      q,
      region,
      category,
      storeId,
      storeSlug,
      storeDomain,
      codesOnly,
      offerMode,
      sort,
      expiring48h,
      includeExpired,
      limit,
    });

    return NextResponse.json({
      coupons,
      count: coupons.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("GET /api/coupons error:", error);
    return NextResponse.json(
      { error: "Failed to load coupons" },
      { status: 500 }
    );
  }
}
