import { NextResponse } from "next/server";
import { checkManualSyncCooldown, runMultiSourceSync } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

/**
 * POST /api/sync/manual
 * Triggered by the header "Refresh" button to pull fresh deals on demand.
 * Protected by a 5-minute cooldown to stay within $0/mo free quotas.
 */
export async function POST() {
  try {
    const cooldown = await checkManualSyncCooldown();
    if (!cooldown.allowed) {
      return NextResponse.json(
        {
          error: `Feeds were refreshed recently. Try again in ${Math.ceil(cooldown.retryAfterSeconds / 60)}m.`,
          retryAfterSeconds: cooldown.retryAfterSeconds,
          lastSyncAt: cooldown.lastSyncAt,
        },
        { status: 429 }
      );
    }

    const summary = await runMultiSourceSync("manual");
    return NextResponse.json(summary);
  } catch (error) {
    console.error("POST /api/sync/manual error:", error);
    return NextResponse.json(
      { error: "Manual refresh failed" },
      { status: 500 }
    );
  }
}
