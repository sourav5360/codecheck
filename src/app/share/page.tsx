import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Share2 } from "lucide-react";
import { getStoreWithCoupons } from "@/lib/db/repository";
import { extractRootDomain } from "@/lib/utils";
import { TopBar } from "@/components/TopBar";
import { FallbackSearchCard } from "@/components/FallbackSearchCard";

export const dynamic = "force-dynamic";

export default async function ShareTargetPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string; text?: string; title?: string }>;
}) {
  const sp = await searchParams;
  const rawInput = sp.url || sp.text || sp.title || "";
  const domain = extractRootDomain(rawInput);

  if (domain) {
    const found = await getStoreWithCoupons(domain, { fetchExternal: true });
    if (found) {
      redirect(`/stores/${encodeURIComponent(found.store.slug)}`);
    }
  }

  const label = domain || sp.title || rawInput || "this store";

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-3xl px-3.5 pt-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Browse
        </Link>

        <div className="mt-3 mb-4 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <Share2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            Share-to-Check looked up{" "}
            <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
              {label}
            </strong>{" "}
            in CodeCheck + DiscountDB
          </span>
        </div>

        <FallbackSearchCard
          query={domain ? domain.split(".")[0] : label}
          heading={`No active codes indexed for ${label}`}
          subtitle="Check the latest community promo codes from the past 30 days:"
        />
      </main>
    </>
  );
}
