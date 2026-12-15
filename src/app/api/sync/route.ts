import { NextRequest, NextResponse } from "next/server";
import { getCouponProvider } from "@/lib/providers";
import { archiveExpiredCoupons, syncFromProvider, syncOffers } from "@/lib/db/repository";
import type { FeedSyncOffer } from "@/lib/types";

export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true; // Open in local dev when CRON_SECRET is unset
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * GET /api/sync
 * Triggered by Vercel Cron (every 6 hours) to run incremental feed sync + expiry cleanup.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sp = request.nextUrl.searchParams;
    const mode = sp.get("mode");
    if (mode === "cleanup") {
      const archivedExpired = await archiveExpiredCoupons();
      return NextResponse.json({
        mode: "cleanup",
        archivedExpired,
        syncedAt: new Date().toISOString(),
      });
    }

    const source = sp.get("source") as "live" | "mock" | null;
    const since = sp.get("since") ?? undefined;
    const provider = getCouponProvider(source ?? undefined);
    const result = await syncFromProvider(provider, { since });

    return NextResponse.json(result);
  } catch (error) {
    console.error("GET /api/sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/sync
 * Supports:
 * 1) Pushing an incremental JSON batch `{ offers: FeedSyncOffer[], provider?: string }`
 *    with `status: "new" | "updated" | "suspended"`.
 * 2) Triggering a provider pull `{ source?: "live" | "mock", since?: string }`.
 */
export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));

    if (Array.isArray(body?.offers)) {
      const result = await syncOffers(
        body.offers as FeedSyncOffer[],
        typeof body.provider === "string" ? body.provider : "webhook-feed"
      );
      return NextResponse.json(result);
    }

    const source = body?.source === "live" || body?.source === "mock" ? body.source : undefined;
    const since = typeof body?.since === "string" ? body.since : undefined;
    const provider = getCouponProvider(source);
    const result = await syncFromProvider(provider, { since });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 }
    );
  }
}
