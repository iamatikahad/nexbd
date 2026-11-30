export interface ThrottleEnv {
  THROTTLE_LIMIT?: string;
  THROTTLE_TTL_MS?: string;
}

/** Production defaults — identical to the previous hardcoded values. */
export const DEFAULT_THROTTLE_LIMIT = 300;
export const DEFAULT_THROTTLE_TTL_MS = 60_000;

export function throttleConfig(env: ThrottleEnv = process.env) {
  const limit = parseInt(env.THROTTLE_LIMIT ?? '', 10);
  const ttl = parseInt(env.THROTTLE_TTL_MS ?? '', 10);
  return {
    limit: Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_THROTTLE_LIMIT,
    ttl: Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_THROTTLE_TTL_MS,
  };
}
