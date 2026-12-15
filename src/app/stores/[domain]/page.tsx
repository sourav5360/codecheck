import { notFound } from "next/navigation";
import { getStoreWithCoupons } from "@/lib/db/repository";
import { StoreDetailView } from "@/components/StoreDetailView";

export const dynamic = "force-dynamic";

export default async function StorePage({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;
  const data = await getStoreWithCoupons(decodeURIComponent(domain));

  if (!data) {
    notFound();
  }

  return (
    <StoreDetailView
      store={data.store}
      initialActiveCoupons={data.activeCoupons}
      initialExpiredCoupons={data.recentlyExpiredCoupons}
    />
  );
}
