import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addWatchlist, listWatchlists, removeWatchlist } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  keyword: z.string().trim().min(2, "Keyword must be at least 2 characters").max(60),
  region: z.enum(["CA", "US", "Global"]).optional().default("Global"),
});

export async function GET() {
  try {
    const watchlists = await listWatchlists();
    return NextResponse.json({ watchlists });
  } catch (error) {
    console.error("GET /api/watchlists error:", error);
    return NextResponse.json({ error: "Failed to load watchlists" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid keyword" }, { status: 400 });
    }
    const watchlist = await addWatchlist(parsed.data.keyword, parsed.data.region);
    return NextResponse.json({ watchlist }, { status: 201 });
  } catch (error) {
    console.error("POST /api/watchlists error:", error);
    return NextResponse.json({ error: "Failed to add watchlist keyword" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing watchlist id" }, { status: 400 });
    }
    await removeWatchlist(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/watchlists error:", error);
    return NextResponse.json({ error: "Failed to remove watchlist keyword" }, { status: 500 });
  }
}
