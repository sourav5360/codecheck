import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { savePushSubscription } from "@/lib/db/repository";

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  couponId: z.string().min(1).nullable().optional(),
  endDate: z.string().nullable().optional(),
  isWatchlistSubscriber: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid push subscription payload" },
        { status: 400 }
      );
    }

    let notifyAt: string | null = null;
    if (parsed.data.endDate) {
      const endMs = new Date(parsed.data.endDate).getTime();
      if (!Number.isNaN(endMs)) {
        notifyAt = new Date(
          Math.max(Date.now() + 60_000, endMs - 24 * 60 * 60 * 1000)
        ).toISOString();
      }
    }

    const saved = await savePushSubscription({
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      couponId: parsed.data.couponId ?? null,
      notifyAt,
      isWatchlistSubscriber: parsed.data.isWatchlistSubscriber,
    });

    return NextResponse.json({ subscription: saved }, { status: 201 });
  } catch (error) {
    console.error("POST /api/push/subscribe error:", error);
    return NextResponse.json(
      { error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}
