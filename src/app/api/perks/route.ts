import { NextRequest, NextResponse } from "next/server";
import { listStoresWithPerks } from "@/lib/db/repository";
import type { Region } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const region = (sp.get("region") ?? "Global") as Region | "all";
    const category = sp.get("category") ?? "all";
    const items = await listStoresWithPerks({ region, category });
    return NextResponse.json({ items, count: items.length });
  } catch (error) {
    console.error("GET /api/perks error:", error);
    return NextResponse.json({ error: "Failed to load perks" }, { status: 500 });
  }
}
