import { listCoupons } from "@/lib/db/repository";
import { BrowseFeed } from "@/components/BrowseFeed";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialCoupons = await listCoupons({
    region: "Global",
    offerMode: "all",
    sort: "best_verified",
    limit: 150,
  });

  return <BrowseFeed initialCoupons={initialCoupons} />;
}
