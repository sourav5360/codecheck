import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAndDiscoverStore } from "@/lib/db/repository";

const resolveSchema = z.object({
  query: z.string().trim().min(2, "Enter a brand name or domain").max(120),
  region: z.enum(["CA", "US", "Global"]).optional().default("CA"),
  postalCode: z.string().trim().optional(),
});

/**
 * POST /api/stores/resolve
 * Dynamic Any-Brand / Any-Domain store resolution:
 * 1. Normalizes slug & infers domain (or uses exact shared domain).
 * 2. Upserts store into DB automatically.
 * 3. Queries DiscountDB API & Flipp local flyers immediately and caches results.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = resolveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a brand name or domain to check codes." },
        { status: 400 }
      );
    }

    const result = await resolveAndDiscoverStore({
      query: parsed.data.query,
      region: parsed.data.region,
      postalCode: parsed.data.postalCode,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/stores/resolve error:", error);
    return NextResponse.json(
      { error: "Failed to resolve brand" },
      { status: 500 }
    );
  }
}
