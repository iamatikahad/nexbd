import { RedisThrottlerStorage } from './redis-throttler.storage';
import { parseRedisConfig } from './redis.config';
import type { RedisService } from './redis.service';

function fakeRedis(opts: {
  enabled?: boolean;
  status?: 'connected' | 'disconnected' | 'connecting' | 'disabled';
  evalResult?: number[] | Error;
  failure?: 'local-fallback' | 'fail-open' | 'fail-closed';
}) {
  const evalMock = jest.fn(async (..._args: unknown[]) => {
    if (opts.evalResult instanceof Error) throw opts.evalResult;
    return opts.evalResult ?? [1, 60, 0, 0];
  });
  const cfg = parseRedisConfig({
    REDIS_ENABLED: String(opts.enabled ?? true),
    REDIS_THROTTLE_FAILURE: opts.failure ?? 'local-fallback',
  } as NodeJS.ProcessEnv);
  const service = {
    getClient: () => ({ eval: evalMock }),
    connectionStatus: opts.status ?? 'connected',
    redisConfig: cfg,
  } as unknown as RedisService;
  return { storage: new RedisThrottlerStorage(service), evalMock, service };
}

const TTL = 60_000;
const LIMIT = 5;
const BLOCK = 30_000;

describe('RedisThrottlerStorage', () => {
  it('uses Lua eval with namespaced keys when connected', async () => {
    const { storage, evalMock } = fakeRedis({ evalResult: [3, 42, 0, 0] });
    const rec = await storage.increment('hashkey', TTL, LIMIT, BLOCK, 'default');
    expect(rec).toEqual({ totalHits: 3, timeToExpire: 42, isBlocked: false, timeToBlockExpire: 0 });
    const args = evalMock.mock.calls[0];
    expect(args[0]).toContain('INCR');
    expect(args[2]).toBe('nexbd:ratelimit:default:hashkey');
    expect(args[3]).toBe('nexbd:ratelimit:default:hashkey:block');
    expect(args[4]).toBe('60'); // ttl sec
    expect(args[5]).toBe('5'); // limit
    expect(args[6]).toBe('30'); // block sec
  });

  it('maps blocked Lua result correctly', async () => {
    const { storage } = fakeRedis({ evalResult: [9, 0, 1, 30] });
    const rec = await storage.increment('k', TTL, LIMIT, BLOCK, 'default');
    expect(rec.isBlocked).toBe(true);
    expect(rec.timeToBlockExpire).toBe(30);
  });

  it('fail-open policy allows requests when Redis errors', async () => {
    const { storage } = fakeRedis({ evalResult: new Error('ECONNREFUSED'), failure: 'fail-open' });
    const rec = await storage.increment('k', TTL, LIMIT, BLOCK, 'default');
    expect(rec.isBlocked).toBe(false);
    expect(rec.totalHits).toBe(0);
  });

  it('fail-closed policy blocks requests when Redis errors', async () => {
    const { storage } = fakeRedis({ evalResult: new Error('ECONNREFUSED'), failure: 'fail-closed' });
    const rec = await storage.increment('k', TTL, LIMIT, BLOCK, 'default');
    expect(rec.isBlocked).toBe(true);
    expect(rec.timeToBlockExpire).toBeGreaterThan(0);
  });

  it('local-fallback counts and blocks per-process when Redis down', async () => {
    const { storage } = fakeRedis({ status: 'disconnected', failure: 'local-fallback' });
    for (let i = 0; i < LIMIT; i++) {
      const rec = await storage.increment('samekey', TTL, LIMIT, BLOCK, 'default');
      expect(rec.isBlocked).toBe(false);
    }
    const over = await storage.increment('samekey', TTL, LIMIT, BLOCK, 'default');
    expect(over.isBlocked).toBe(true);
    expect(over.timeToBlockExpire).toBeGreaterThan(0);
  });

  it('local-fallback windows are independent per key', async () => {
    const { storage } = fakeRedis({ status: 'disconnected' });
    for (let i = 0; i < LIMIT + 1; i++) await storage.increment('a', TTL, LIMIT, BLOCK, 'default');
    const other = await storage.increment('b', TTL, LIMIT, BLOCK, 'default');
    expect(other.isBlocked).toBe(false);
    expect(other.totalHits).toBe(1);
  });

  it('local-fallback stays bounded under key flood', async () => {
    const { storage } = fakeRedis({ status: 'disconnected' });
    for (let i = 0; i < 12_000; i++) {
      await storage.increment(`k${i}`, TTL, LIMIT, BLOCK, 'default');
    }
    const rec = await storage.increment('last', TTL, LIMIT, BLOCK, 'default');
    expect(rec.totalHits).toBe(1);
  });
});
