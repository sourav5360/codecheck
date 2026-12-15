import type { ExtractedOffer, RawFeedItem, SourceName } from "../types";

export interface CouponProviderResult {
  rawItems?: RawFeedItem[];
  offers?: ExtractedOffer[];
}

export interface CouponProvider {
  readonly name: SourceName;
  fetch(options?: { domain?: string }): Promise<CouponProviderResult>;
}
