import { NextRequest, NextResponse } from "next/server";
import { listStores } from "@/lib/db/repository";
import type { Region } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawRegion = (request.nextUrl.searchParams.get("region") ?? "Global") as Region | "all";
    const stores = await listStores(rawRegion);
    return NextResponse.json({ stores, count: stores.length });
  } catch (error) {
    console.error("GET /api/stores error:", error);
    return NextResponse.json({ error: "Failed to load stores" }, { status: 500 });
  }
}
