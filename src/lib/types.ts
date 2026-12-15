export type Region = "CA" | "US" | "Global";

export type DiscountType =
  | "percent"
  | "fixed"
  | "free_shipping"
  | "bogo"
  | "deal";

export type CouponStatus =
  | "active"
  | "expired"
  | "suspended"
  | "demoted"
  | "pending";

export type FailureReason = "expired" | "min_spend" | "invalid";

export type SortOption =
  | "best_verified"
  | "highest_discount"
  | "expiring_soonest"
  | "newest";

export interface StoreDTO {
  id: string;
  name: string;
  domain: string;
  region: Region;
  logoUrl: string | null;
  storeUrl: string;
  activeCouponCount?: number;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
}

export interface CouponDTO {
  id: string;
  storeId: string;
  categoryId: string | null;
  code: string;
  normalizedCode: string;
  title: string;
  terms: string | null;
  discountType: DiscountType;
  discountValue: number | null;
  minSpend: number | null;
  isSitewide: boolean;
  newUsersOnly: boolean;
  region: Region;
  url: string | null;
  sourceNetwork: string;
  startDate: string | null;
  endDate: string | null;
  isOngoing: boolean;
  status: CouponStatus;
  successCount: number;
  failCount: number;
  successRate: number;
  totalVotes: number;
  lastVerifiedAt: string | null;
  fetchedAt: string;
  store: {
    id: string;
    name: string;
    domain: string;
    region: Region;
    logoUrl: string | null;
    storeUrl: string;
  };
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

export interface CouponQueryParams {
  q?: string;
  region?: Region | "all";
  category?: string;
  storeId?: string;
  storeDomain?: string;
  sort?: SortOption;
  expiring48h?: boolean;
  includeExpired?: boolean;
  limit?: number;
}

export interface FeedSyncOffer {
  store: string;
  store_domain?: string;
  store_url?: string;
  title: string;
  code: string;
  offer_type?: string; // "percent" | "fixed" | "free_shipping" | "bogo" | "deal"
  discount_value?: number | null;
  min_spend?: number | null;
  is_sitewide?: boolean;
  new_users_only?: boolean;
  categories?: string[];
  region?: string;
  terms?: string | null;
  url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_ongoing?: boolean;
  status?: "new" | "updated" | "suspended" | "active" | "expired";
  source_network?: string;
  success_count?: number;
  fail_count?: number;
  last_verified_at?: string | null;
}

export interface SyncResult {
  provider: string;
  fetched: number;
  inserted: number;
  updated: number;
  suspended: number;
  archivedExpired: number;
  skipped: number;
  syncedAt: string;
}

export const CATEGORIES_LIST: Array<{ name: string; slug: string }> = [
  { name: "Electronics", slug: "electronics" },
  { name: "Household & Home", slug: "household-home" },
  { name: "Groceries & Food", slug: "groceries-food" },
  { name: "Fashion", slug: "fashion" },
  { name: "Health & Beauty", slug: "health-beauty" },
  { name: "Travel", slug: "travel" },
  { name: "Automotive", slug: "automotive" },
  { name: "Software", slug: "software" },
];
