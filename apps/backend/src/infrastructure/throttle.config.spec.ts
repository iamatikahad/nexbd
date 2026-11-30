import { throttleConfig, DEFAULT_THROTTLE_LIMIT, DEFAULT_THROTTLE_TTL_MS } from './throttle.config';

describe('throttleConfig', () => {
  it('returns production defaults when env vars are absent', () => {
    expect(throttleConfig({})).toEqual({ limit: DEFAULT_THROTTLE_LIMIT, ttl: DEFAULT_THROTTLE_TTL_MS });
    expect(DEFAULT_THROTTLE_LIMIT).toBe(300);
    expect(DEFAULT_THROTTLE_TTL_MS).toBe(60_000);
  });

  it('honors valid env overrides', () => {
    expect(throttleConfig({ THROTTLE_LIMIT: '100000', THROTTLE_TTL_MS: '60000' })).toEqual({ limit: 100000, ttl: 60000 });
  });

  it('falls back to defaults on invalid values', () => {
    expect(throttleConfig({ THROTTLE_LIMIT: 'abc', THROTTLE_TTL_MS: '-5' })).toEqual({ limit: 300, ttl: 60_000 });
    expect(throttleConfig({ THROTTLE_LIMIT: '0' })).toEqual({ limit: 300, ttl: 60_000 });
  });
});
