import { NextResponse } from "next/server";
import { getLastSyncRun } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const lastRun = await getLastSyncRun();
  return NextResponse.json({
    lastSyncAt: lastRun?.createdAt ?? null,
    lastRun,
  });
}
