import {
  listCoupons,
  listPriceWatches,
  listStores,
  listWatchlists,
} from "@/lib/db/repository";
import { SavedView } from "@/components/SavedView";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const [allCoupons, allStores, initialWatchlists, initialPriceWatches] =
    await Promise.all([
      listCoupons({ region: "all", codesOnly: false, includeExpired: true, limit: 200 }),
      listStores("all"),
      listWatchlists(),
      listPriceWatches(),
    ]);

  return (
    <SavedView
      allCoupons={allCoupons}
      allStores={allStores}
      initialWatchlists={initialWatchlists}
      initialPriceWatches={initialPriceWatches}
    />
  );
}
