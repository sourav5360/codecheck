import type { FeedSyncOffer } from "../types";

export interface CouponProviderFetchOptions {
  /** ISO timestamp for incremental syncs (only fetch offers updated since this time) */
  since?: string;
  /** Optional region filter */
  region?: string;
}

export interface CouponProvider {
  readonly name: string;
  fetchOffers(options?: CouponProviderFetchOptions): Promise<FeedSyncOffer[]>;
}
