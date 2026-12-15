import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractOffersFromFeedItems } from "@/lib/extractor/llm-extractor";

const parseSchema = z.object({
  text: z.string().trim().min(5, "Paste an email or SMS message to parse").max(8000),
});

/**
 * POST /api/parse-text
 * Runs the shared two-stage regex + free LLM extractor on pasted promo emails or SMS texts
 * so the Submit form can auto-fill Store, Code, Discount, Min. Spend, and Expiry Date.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = parseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please paste a promo email or SMS message." },
        { status: 400 }
      );
    }

    const lines = parsed.data.text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const title = lines[0]?.slice(0, 140) ?? "Promo Email";

    const offers = await extractOffersFromFeedItems([
      {
        sourceGuid: `paste:${Date.now()}`,
        sourceName: "manual",
        sourceUrl: null,
        title,
        body: parsed.data.text,
      },
    ]);

    const first = offers[0];
    if (!first) {
      return NextResponse.json(
        { error: "Couldn't find a promo code in that text. You can fill the form manually below." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      extracted: {
        storeName: first.store_name,
        storeUrl: first.store_domain && first.store_domain !== "deals.codecheck.app"
          ? `https://${first.store_domain}`
          : "",
        categorySlug: first.category,
        region: first.region,
        code: first.offer_type === "code" ? first.code : "",
        title: first.title,
        discountType: first.discount_type,
        discountValue: first.discount_value,
        maxDiscount: first.max_discount,
        minSpend: first.min_spend,
        endDate: first.end_date ? first.end_date.slice(0, 10) : "",
        terms: first.terms ?? "",
      },
    });
  } catch (error) {
    console.error("POST /api/parse-text error:", error);
    return NextResponse.json({ error: "Failed to parse text" }, { status: 500 });
  }
}
