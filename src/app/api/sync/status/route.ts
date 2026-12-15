import { NextResponse } from "next/server";
import { getLastSyncRun, getLastSyncSummary } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const [lastRun, lastSummary] = await Promise.all([
    getLastSyncRun(),
    Promise.resolve(getLastSyncSummary()),
  ]);
  return NextResponse.json({
    lastSyncAt: lastSummary?.lastSyncAt ?? lastRun?.createdAt ?? null,
    lastRun,
    lastSummary,
  });
}
