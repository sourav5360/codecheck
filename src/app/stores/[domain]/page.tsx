import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getStoreWithCoupons } from "@/lib/db/repository";
import { StoreDetailView } from "@/components/StoreDetailView";
import { TopBar } from "@/components/TopBar";
import { FallbackSearchCard } from "@/components/FallbackSearchCard";

export const dynamic = "force-dynamic";

export default async function StorePage({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;
  const decoded = decodeURIComponent(domain);
  const data = await getStoreWithCoupons(decoded, { fetchExternal: true });

  if (!data) {
    return (
      <>
        <TopBar />
        <main className="mx-auto max-w-3xl px-3.5 pt-4">
          <Link
            href="/stores"
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All stores
          </Link>
          <FallbackSearchCard
            query={decoded}
            heading={`No indexed codes yet for "${decoded}"`}
            subtitle="We checked our database and DiscountDB. Search recent Reddit or RedFlagDeals threads in 1 tap:"
          />
        </main>
      </>
    );
  }

  return (
    <StoreDetailView
      store={data.store}
      initialActiveCoupons={data.activeCoupons}
      initialExpiredCoupons={data.recentlyExpiredCoupons}
    />
  );
}
