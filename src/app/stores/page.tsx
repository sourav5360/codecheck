import { listStores } from "@/lib/db/repository";
import { StoresDirectory } from "@/components/StoresDirectory";

export const dynamic = "force-dynamic";

export default async function StoresPage() {
  const stores = await listStores("Global");
  return <StoresDirectory initialStores={stores} />;
}
