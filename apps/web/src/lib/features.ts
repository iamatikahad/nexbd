// Central feature flags. Infrastructure-pending features are OFF by default.
// Enable only after backend support is implemented and verified.
export const FEATURES = {
  videoPublishing: false,
  podcastPublishing: false,
  liveStreaming: false,
} as const;

export type FeatureKey = keyof typeof FEATURES;
export const isFeatureEnabled = (k: FeatureKey) => FEATURES[k];
