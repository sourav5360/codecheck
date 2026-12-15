import { NextRequest, NextResponse } from "next/server";
import {
  searchAmazonCaProducts,
  searchAndMatchProducts,
} from "@/lib/providers/product-search";
import type { Region } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_REGIONS = new Set<Region>(["CA", "US", "Global"]);

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") ?? "").trim();
    if (q.length < 2) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to compare prices." },
        { status: 400 }
      );
    }

    const rawRegion = (sp.get("region") ?? "CA") as Region;
    const region = VALID_REGIONS.has(rawRegion) ? rawRegion : "CA";
    const onSale = sp.get("onSale") === "true" || sp.get("onSale") === "1";
    const engine = sp.get("engine") === "amazon" ? "amazon" : "google_shopping";

    if (engine === "amazon") {
      const response = await searchAmazonCaProducts({ query: q });
      return NextResponse.json(response);
    }

    const response = await searchAndMatchProducts({
      query: q,
      region,
      onSale,
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/products/search error:", error);
    return NextResponse.json(
      { error: "Product search failed" },
      { status: 500 }
    );
  }
}
