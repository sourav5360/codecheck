import { getStoreWithCoupons, resolveAndDiscoverStore } from "@/lib/db/repository";
import { StoreDetailView } from "@/components/StoreDetailView";

export const dynamic = "force-dynamic";

export default async function StorePage({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;
  const decoded = decodeURIComponent(domain);
  let data = await getStoreWithCoupons(decoded, { fetchExternal: true });

  // Dynamic Any-Brand / Any-Domain fallback: auto-create & query DiscountDB + Flipp
  if (!data) {
    const resolved = await resolveAndDiscoverStore({ query: decoded });
    data = await getStoreWithCoupons(resolved.slug, { fetchExternal: false });
    if (!data) {
      data = {
        store: resolved.store,
        activeCoupons: [],
        recentlyExpiredCoupons: [],
        perks: [],
      };
    }
  }

  return (
    <StoreDetailView
      store={data.store}
      initialActiveCoupons={data.activeCoupons}
      initialExpiredCoupons={data.recentlyExpiredCoupons}
      perks={data.perks}
    />
  );
}
