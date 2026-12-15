import { listCoupons, listStores } from "@/lib/db/repository";
import { SavedView } from "@/components/SavedView";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const [allCoupons, allStores] = await Promise.all([
    listCoupons({ region: "all", includeExpired: true, limit: 200 }),
    listStores("all"),
  ]);

  return <SavedView allCoupons={allCoupons} allStores={allStores} />;
}
