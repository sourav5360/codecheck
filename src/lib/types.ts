export type Region = "CA" | "US" | "Global";

export type OfferType = "code" | "deal" | "clip_coupon";

export type DiscountType = "percent" | "fixed" | "free_ship" | "bogo";

export type SourceName =
  | "discountdb"
  | "rfd"
  | "dealnews"
  | "amazon_drops"
  | "slickdeals"
  | "smartcanucks"
  | "youtube"
  | "social"
  | "manual"
  | "email"
  | "seed";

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

export type StoreCategorySlug =
  | "phones-tech"
  | "clothing"
  | "electronics"
  | "home"
  | "groceries"
  | "food-delivery"
  | "beauty"
  | "travel"
  | "auto";

export const STORE_CATEGORIES: Array<{
  slug: "all" | StoreCategorySlug;
  label: string;
}> = [
  { slug: "all", label: "All" },
  { slug: "phones-tech", label: "Phones & Tech" },
  { slug: "clothing", label: "Clothing" },
  { slug: "electronics", label: "Electronics" },
  { slug: "home", label: "Home" },
  { slug: "groceries", label: "Groceries" },
  { slug: "food-delivery", label: "Food & Delivery" },
  { slug: "beauty", label: "Beauty" },
  { slug: "travel", label: "Travel" },
  { slug: "auto", label: "Auto" },
];

export interface StoreDTO {
  id: string;
  name: string;
  slug: string;
  domain: string;
  region: Region;
  category: StoreCategorySlug;
  logoUrl: string | null;
  storeUrl: string;
  cashbackPortals: string[];
  stackingNote: string | null;
  discountTip: string | null;
  lastExternalFetchAt: string | null;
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
  offerType: OfferType;
  title: string;
  terms: string | null;
  discountType: DiscountType;
  discountValue: number | null;
  salePrice?: number | null;
  originalPrice?: number | null;
  maxDiscount: number | null;
  minSpend: number | null;
  isSitewide: boolean;
  newUsersOnly: boolean;
  isAppExclusive: boolean;
  region: Region;
  url: string | null;
  productName: string | null;
  productUrl: string | null;
  productImageUrl: string | null;
  sourceName: SourceName;
  sourceUrl: string | null;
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
    slug: string;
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
  storeSlug?: string;
  storeDomain?: string;
  codesOnly?: boolean;
  offerMode?: "all" | "codes" | "amazon_drops";
  sort?: SortOption;
  expiring48h?: boolean;
  includeExpired?: boolean;
  limit?: number;
}

export interface RawFeedItem {
  sourceGuid: string;
  sourceName: SourceName;
  sourceUrl: string | null;
  title: string;
  body: string;
  regionHint?: Region;
  categoryHint?: string;
  storeNameHint?: string;
  storeDomainHint?: string;
  productNameHint?: string | null;
  productUrlHint?: string | null;
  productImageUrlHint?: string | null;
  publishedAt?: string | null;
}

export interface ExtractedOffer {
  sourceGuid?: string;
  store_name: string;
  store_domain: string;
  region: Region;
  category: string;
  offer_type: OfferType;
  code: string;
  title: string;
  discount_type: DiscountType;
  discount_value: number | null;
  sale_price?: number | null;
  original_price?: number | null;
  max_discount: number | null;
  min_spend: number | null;
  is_sitewide?: boolean;
  new_users_only?: boolean;
  is_app_exclusive?: boolean;
  end_date: string | null;
  terms: string | null;
  url?: string | null;
  product_name?: string | null;
  product_url?: string | null;
  product_image_url?: string | null;
  source_name: SourceName;
  source_url?: string | null;
  status?: "active" | "expired" | "suspended";
  success_count?: number;
  fail_count?: number;
  last_verified_at?: string | null;
}

export interface SyncRunDTO {
  id: string;
  triggerType: "cron" | "manual";
  itemsFetched: number;
  codesAdded: number;
  status: "success" | "partial" | "error";
  createdAt: string;
}

export interface WatchlistDTO {
  id: string;
  keyword: string;
  region: Region;
  createdAt: string;
}

export interface ProductComparisonItem {
  id: string;
  title: string;
  merchantName: string;
  merchantDomain: string;
  price: number;
  originalPrice: number | null;
  currency: string;
  productUrl: string;
  thumbnailUrl: string | null;
  rating: number | null;
  reviewsCount: number | null;
  onSale: boolean;
  bestCoupon: {
    id: string;
    code: string;
    title: string;
    discountLabel: string;
    savings: number;
    terms: string | null;
    minSpend: number | null;
    maxDiscount: number | null;
    successRate: number;
  } | null;
  estimatedNetPrice: number;
}

export interface AmazonProductResult {
  asin: string;
  title: string;
  productUrl: string;
  thumbnailUrl: string | null;
  price: number | null;
  originalPrice: number | null;
  currency: string;
  rating: number | null;
  reviewsCount: number | null;
  badges: string[];
  saveWithCoupon: string | null;
  hasDeal: boolean;
  camelUrl: string;
}

export interface ProductSearchResponse {
  query: string;
  region: Region;
  onSale: boolean;
  engine?: "google_shopping" | "amazon";
  provider: "serpapi" | "serper" | "demo";
  cached: boolean;
  cacheExpiresAt: string;
  results: ProductComparisonItem[];
  amazonResults?: AmazonProductResult[];
}

export interface FlyerItemDTO {
  id: string;
  name: string;
  merchant: string;
  merchantLogoUrl: string | null;
  currentPrice: number | null;
  originalPrice: number | null;
  prePriceText: string | null;
  saleStory: string | null;
  imageUrl: string | null;
  validFrom: string | null;
  validTo: string | null;
  category: string | null;
}

export interface FlyerSummaryDTO {
  id: string;
  merchant: string;
  title: string;
  category: string | null;
  thumbnailUrl: string | null;
  validFrom: string | null;
  validTo: string | null;
}

export interface FlyerResponse {
  postalCode: string;
  locale: "en-ca" | "en-us";
  cached: boolean;
  flyers?: FlyerSummaryDTO[];
  items: FlyerItemDTO[];
}

export interface PriceWatchDTO {
  id: string;
  productName: string;
  query: string;
  productUrl: string | null;
  targetPrice: number;
  lastSeenPrice: number | null;
  region: Region;
  lastCheckedAt: string | null;
  createdAt: string;
}

export type LoyaltyBarcodeFormat = "CODE128" | "EAN13" | "QR";

export interface LoyaltyCardItem {
  id: string;
  label: string;
  cardNumber: string;
  barcodeFormat: LoyaltyBarcodeFormat;
  accentColor: string;
}

export interface ClippedFlyerItem {
  item: FlyerItemDTO;
  used: boolean;
  clippedAt: number;
}

export interface SavingsEntry {
  id: string;
  amount: number;
  label: string;
  createdAt: number;
}

export type PerkType =
  | "student"
  | "email_signup"
  | "sms_signup"
  | "first_app"
  | "membership_epp"
  | "birthday";

export interface StorePerkDTO {
  id: string;
  storeId: string;
  perkType: PerkType;
  provider: string;
  discountSummary: string;
  claimUrl: string;
  stackableNote: string | null;
  verifiedAt: string;
}

export interface StoreWithPerksDTO {
  store: StoreDTO;
  perks: StorePerkDTO[];
}

export interface MyPerksProfile {
  student: boolean;
  studentProviders: {
    unidays: boolean;
    studentBeans: boolean;
    spc: boolean;
    directSchool: boolean;
  };
  emailSms: boolean;
  firstApp: boolean;
  membershipsEpp: boolean;
  membershipProviders: {
    caaAaa: boolean;
    employerEpp: boolean;
    costco: boolean;
    prime: boolean;
  };
  birthday: boolean;
  baseEmail: string;
}

export const DEFAULT_MY_PERKS: MyPerksProfile = {
  student: false,
  studentProviders: {
    unidays: true,
    studentBeans: true,
    spc: true,
    directSchool: true,
  },
  emailSms: true,
  firstApp: true,
  membershipsEpp: false,
  membershipProviders: {
    caaAaa: true,
    employerEpp: true,
    costco: true,
    prime: true,
  },
  birthday: false,
  baseEmail: "",
};

export interface SyncSummary {
  triggerType: "cron" | "manual";
  itemsFetched: number;
  codesAdded: number;
  codesUpdated: number;
  archivedExpired: number;
  watchlistMatches: Array<{ keyword: string; couponCode: string; title: string }>;
  priceDropHits?: Array<{
    watchId: string;
    productName: string;
    targetPrice: number;
    foundPrice: number;
    merchant: string;
  }>;
  sources: Array<{
    name: string;
    fetched: number;
    added: number;
    error?: string;
  }>;
  lastSyncAt: string;
}

export const CATEGORIES_LIST: Array<{ name: string; slug: string }> = [
  { name: "Electronics", slug: "electronics" },
  { name: "Household & Home", slug: "household-home" },
  { name: "Groceries", slug: "groceries" },
  { name: "Food & Delivery", slug: "food-delivery" },
  { name: "Fashion", slug: "fashion" },
  { name: "Health & Beauty", slug: "health-beauty" },
  { name: "Travel", slug: "travel" },
  { name: "Automotive", slug: "automotive" },
  { name: "Software", slug: "software" },
];

export const FOOD_SUBCATEGORIES: Array<{
  slug: "all" | "delivery-apps" | "pizza-fast-food" | "meal-kits";
  label: string;
}> = [
  { slug: "all", label: "All Food" },
  { slug: "delivery-apps", label: "Delivery Apps" },
  { slug: "pizza-fast-food", label: "Pizza & Fast Food" },
  { slug: "meal-kits", label: "Meal Kits" },
];
