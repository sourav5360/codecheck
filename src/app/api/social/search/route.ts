import { NextRequest, NextResponse } from "next/server";
import { searchSocialCodes } from "@/lib/providers/social";
import type { Region } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_REGIONS = new Set<Region>(["CA", "US", "Global"]);

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const store = (sp.get("store") ?? "").trim();
    if (store.length < 2) {
      return NextResponse.json(
        { error: "Provide a store name to scan social media." },
        { status: 400 }
      );
    }

    const rawRegion = (sp.get("region") ?? "CA") as Region;
    const region = VALID_REGIONS.has(rawRegion) ? rawRegion : "CA";

    const data = await searchSocialCodes({ store, region });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/social/search error:", error);
    return NextResponse.json(
      { error: "Social media scan failed" },
      { status: 500 }
    );
  }
}
