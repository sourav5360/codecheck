import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordVerification } from "@/lib/db/repository";

const verifySchema = z.object({
  worked: z.boolean(),
  failureReason: z.enum(["expired", "min_spend", "invalid"]).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid verification payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await recordVerification({
      couponId: id,
      worked: parsed.data.worked,
      failureReason: parsed.data.failureReason ?? null,
    });

    if (!result) {
      return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
    }

    return NextResponse.json({
      coupon: result.coupon,
      demoted: result.demoted,
    });
  } catch (error) {
    console.error("POST /api/coupons/[id]/verify error:", error);
    return NextResponse.json(
      { error: "Failed to record verification" },
      { status: 500 }
    );
  }
}
