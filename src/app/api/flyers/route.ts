import { NextRequest, NextResponse } from "next/server";
import { fetchLocalFlyers } from "@/lib/providers/flipp";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const postalCode = sp.get("postalCode") ?? undefined;
    const category = sp.get("category") ?? undefined;
    const merchant = sp.get("merchant") ?? undefined;

    const data = await fetchLocalFlyers({ postalCode, category, merchant });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/flyers error:", error);
    return NextResponse.json(
      { error: "Failed to load local weekly flyers" },
      { status: 500 }
    );
  }
}
