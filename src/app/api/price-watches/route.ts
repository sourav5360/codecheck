import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addPriceWatch,
  listPriceWatches,
  removePriceWatch,
} from "@/lib/db/repository";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  productName: z.string().trim().min(2).max(160),
  query: z.string().trim().min(2).max(120),
  productUrl: z.string().trim().url().nullable().optional(),
  targetPrice: z.number().positive().max(100000),
  lastSeenPrice: z.number().positive().max(100000).nullable().optional(),
  region: z.enum(["CA", "US", "Global"]).optional().default("CA"),
});

export async function GET() {
  try {
    const priceWatches = await listPriceWatches();
    return NextResponse.json({ priceWatches });
  } catch (error) {
    console.error("GET /api/price-watches error:", error);
    return NextResponse.json(
      { error: "Failed to load droplist" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid target price" },
        { status: 400 }
      );
    }

    const priceWatch = await addPriceWatch({
      productName: parsed.data.productName,
      query: parsed.data.query,
      productUrl: parsed.data.productUrl ?? null,
      targetPrice: parsed.data.targetPrice,
      lastSeenPrice: parsed.data.lastSeenPrice ?? null,
      region: parsed.data.region,
    });

    return NextResponse.json({ priceWatch }, { status: 201 });
  } catch (error) {
    console.error("POST /api/price-watches error:", error);
    return NextResponse.json(
      { error: "Failed to save price watch" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  await removePriceWatch(id);
  return NextResponse.json({ deleted: true });
}
