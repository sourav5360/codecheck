import { NextRequest, NextResponse } from "next/server";
import { searchLocalFlyers } from "@/lib/providers/flipp";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") ?? "").trim();
    if (q.length < 2) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to search local flyers." },
        { status: 400 }
      );
    }

    const postalCode = sp.get("postalCode") ?? undefined;
    const data = await searchLocalFlyers({ postalCode, query: q });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/flyers/search error:", error);
    return NextResponse.json(
      { error: "Failed to search local flyers" },
      { status: 500 }
    );
  }
}
