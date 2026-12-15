import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { submitUserCoupon } from "@/lib/db/repository";

const submitSchema = z.object({
  storeName: z.string().trim().min(2, "Store name is required").max(80),
  storeUrl: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  categorySlug: z.string().trim().min(2),
  region: z.enum(["CA", "US", "Global"]),
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters")
    .max(40, "Code is too long"),
  title: z.string().trim().min(4, "Short title is required").max(140),
  discountType: z.enum(["percent", "fixed", "free_ship", "bogo"]),
  discountValue: z.number().positive().max(10000).nullable().optional(),
  maxDiscount: z.number().positive().max(10000).nullable().optional(),
  minSpend: z.number().nonnegative().max(50000).nullable().optional(),
  endDate: z.string().nullable().optional(),
  terms: z.string().trim().max(600).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = submitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please check your submission fields", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await submitUserCoupon({
      ...parsed.data,
      storeUrl: parsed.data.storeUrl || undefined,
    });

    return NextResponse.json(
      {
        submission: result,
        message: "Code saved and live in CodeCheck.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/submissions error:", error);
    return NextResponse.json(
      { error: "Failed to save coupon" },
      { status: 500 }
    );
  }
}
