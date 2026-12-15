import { NextRequest, NextResponse } from "next/server";
import { runMultiSourceSync } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * GET /api/sync
 * Triggered once per day by Vercel Hobby Cron ("0 12 * * *").
 * Keeps Supabase Free active, pulls all free feeds, and archives expired codes.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runMultiSourceSync("cron");
    return NextResponse.json(summary);
  } catch (error) {
    console.error("GET /api/sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 }
    );
  }
}
