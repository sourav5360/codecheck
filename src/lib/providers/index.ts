import { LiveFeedAdapter } from "./live-feed-adapter";
import { MockSeedAdapter } from "./mock-seed-adapter";
import type { CouponProvider } from "./types";

export { LiveFeedAdapter } from "./live-feed-adapter";
export { MockSeedAdapter, buildSeedOffers, SEED_STORES } from "./mock-seed-adapter";
export type { CouponProvider, CouponProviderFetchOptions } from "./types";

export function getCouponProvider(source?: "live" | "mock"): CouponProvider {
  if (source === "mock") {
    return new MockSeedAdapter();
  }

  const live = new LiveFeedAdapter();
  if (source === "live" || live.isConfigured()) {
    return live;
  }

  return new MockSeedAdapter();
}
