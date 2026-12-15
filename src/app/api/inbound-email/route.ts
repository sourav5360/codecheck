import { NextRequest, NextResponse } from "next/server";
import { extractOffersFromFeedItems } from "@/lib/extractor/llm-extractor";
import { upsertExtractedOffers } from "@/lib/db/repository";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.INBOUND_WEBHOOK_SECRET?.trim();
  if (!secret) return true;
  const auth = request.headers.get("authorization");
  const headerSecret = request.headers.get("x-webhook-secret");
  return auth === `Bearer ${secret}` || headerSecret === secret;
}

/**
 * POST /api/inbound-email
 * Optional webhook (protected by INBOUND_WEBHOOK_SECRET) for Cloudflare Email Routing
 * or any email-to-HTTP forwarder. Parses promo emails via the shared extractor and saves
 * directly into CodeCheck with source_name = "email".
 */
export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const subject = typeof body?.subject === "string" ? body.subject : "Forwarded Promo Email";
    const textBody =
      typeof body?.text === "string"
        ? body.text
        : typeof body?.html === "string"
          ? body.html.replace(/<[^>]+>/g, " ")
          : "";

    if (!textBody.trim()) {
      return NextResponse.json({ error: "Empty email body" }, { status: 400 });
    }

    const offers = await extractOffersFromFeedItems([
      {
        sourceGuid: `email:${Date.now()}:${subject.slice(0, 32)}`,
        sourceName: "email",
        sourceUrl: null,
        title: subject.slice(0, 140),
        body: textBody.slice(0, 4000),
      },
    ]);

    const codeOffers = offers.filter((o) => o.offer_type === "code");
    const { added, updated } = await upsertExtractedOffers(codeOffers);

    return NextResponse.json({
      parsed: codeOffers.length,
      added,
      updated,
      codes: codeOffers.map((o) => ({ store: o.store_name, code: o.code })),
    });
  } catch (error) {
    console.error("POST /api/inbound-email error:", error);
    return NextResponse.json({ error: "Failed to process inbound email" }, { status: 500 });
  }
}
