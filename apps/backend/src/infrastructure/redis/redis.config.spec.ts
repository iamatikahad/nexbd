import { parseRedisConfig, describeRedisConfig, DEFAULT_REDIS_CONFIG } from './redis.config';

const env = (o: Record<string, string>) => o as NodeJS.ProcessEnv;

describe('parseRedisConfig', () => {
  it('defaults to disabled', () => {
    const cfg = parseRedisConfig(env({}));
    expect(cfg.enabled).toBe(false);
    expect(cfg).toMatchObject(DEFAULT_REDIS_CONFIG);
  });

  it('enables with discrete host/port', () => {
    const cfg = parseRedisConfig(env({ REDIS_ENABLED: 'true', REDIS_HOST: '10.0.0.5', REDIS_PORT: '6380' }));
    expect(cfg.enabled).toBe(true);
    expect(cfg.host).toBe('10.0.0.5');
    expect(cfg.port).toBe(6380);
  });

  it('parses REDIS_URL including auth, tls and db', () => {
    const cfg = parseRedisConfig(env({
      REDIS_ENABLED: 'true',
      REDIS_URL: 'rediss://alice:s3cret@redis.internal:6380/2',
    }));
    expect(cfg.tls).toBe(true);
    expect(cfg.username).toBe('alice');
    expect(cfg.password).toBe('s3cret');
    expect(cfg.port).toBe(6380);
    expect(cfg.db).toBe(2);
  });

  it('rejects bad URL protocol', () => {
    expect(() => parseRedisConfig(env({ REDIS_URL: 'http://x:6379' }))).toThrow(/protocol/);
    expect(() => parseRedisConfig(env({ REDIS_URL: 'not a url' }))).toThrow(/REDIS_URL/);
  });

  it('rejects invalid port', () => {
    expect(() => parseRedisConfig(env({ REDIS_PORT: '0' }))).toThrow(/REDIS_PORT/);
    expect(() => parseRedisConfig(env({ REDIS_PORT: '70000' }))).toThrow(/REDIS_PORT/);
    expect(() => parseRedisConfig(env({ REDIS_PORT: 'abc' }))).toThrow(/REDIS_PORT/);
  });

  it('rejects invalid timeouts and retries', () => {
    expect(() => parseRedisConfig(env({ REDIS_COMMAND_TIMEOUT_MS: '-5' }))).toThrow(/REDIS_COMMAND_TIMEOUT_MS/);
    expect(() => parseRedisConfig(env({ REDIS_MAX_RETRIES: '99' }))).toThrow(/REDIS_MAX_RETRIES/);
  });

  it('rejects invalid db and failure policy', () => {
    expect(() => parseRedisConfig(env({ REDIS_DB: '16' }))).toThrow(/REDIS_DB/);
    expect(() => parseRedisConfig(env({ REDIS_THROTTLE_FAILURE: 'yolo' }))).toThrow(/REDIS_THROTTLE_FAILURE/);
  });

  it('accepts all failure policies', () => {
    for (const p of ['local-fallback', 'fail-open', 'fail-closed']) {
      expect(parseRedisConfig(env({ REDIS_THROTTLE_FAILURE: p })).throttleFailure).toBe(p);
    }
  });

  it('describeRedisConfig never leaks secrets', () => {
    const cfg = parseRedisConfig(env({
      REDIS_ENABLED: 'true',
      REDIS_URL: 'redis://:hunter2@db:6379/0',
    }));
    const desc = describeRedisConfig(cfg);
    expect(desc).not.toContain('hunter2');
    expect(desc).toContain('host=db');
  });
});
