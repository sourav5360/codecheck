import { NextRequest, NextResponse } from "next/server";
import { getStoreWithCoupons } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ domain: string }> }
) {
  try {
    const { domain } = await context.params;
    const data = await getStoreWithCoupons(decodeURIComponent(domain), {
      fetchExternal: true,
    });

    if (!data) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/stores/[domain] error:", error);
    return NextResponse.json({ error: "Failed to load store" }, { status: 500 });
  }
}
