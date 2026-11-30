import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from './redis.service';
import type { ThrottleFailurePolicy } from './redis.config';

/** Mirrors @nestjs/throttler's ThrottlerStorageRecord (not re-exported by index). */
interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

/**
 * Atomic fixed-window counter implemented as a single Redis Lua script:
 *   1. If the block key is alive -> report blocked (no counter increment,
 *      matching in-memory semantics where hits freeze during a block).
 *   2. INCR hit counter; set window TTL on first hit.
 *   3. If hits exceed limit and blockDuration > 0 -> set block key.
 * Returns { hits, timeToExpireSec, blocked, timeToBlockExpireSec }.
 *
 * Keys are already sha256 hashes produced by ThrottlerGuard.generateKey —
 * bounded length, no raw IPs/user input. We add the namespaced prefix and
 * throttler name for multi-tenant safety.
 */
const INCREMENT_LUA = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttlSec = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockSec = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl > 0 then
  local hits = tonumber(redis.call('GET', hitKey) or '0')
  return { hits, 0, 1, math.ceil(blockTtl / 1000) }
end

local hits = redis.call('INCR', hitKey)
if hits == 1 then
  redis.call('EXPIRE', hitKey, ttlSec)
end
local pttl = redis.call('PTTL', hitKey)
local timeToExpire = math.ceil(pttl / 1000)
if pttl < 0 then timeToExpire = ttlSec end

if limit > 0 and hits > limit and blockSec > 0 then
  redis.call('SET', blockKey, '1', 'PX', blockSec * 1000)
  return { hits, timeToExpire, 1, blockSec }
end
return { hits, timeToExpire, 0, 0 }
`;

interface FallbackEntry {
  hits: number;
  expiresAt: number;
  blockExpiresAt: number;
}

/**
 * Redis-backed ThrottlerStorage for @nestjs/throttler 6.x.
 *
 * Failure policy (REDIS_THROTTLE_FAILURE):
 *  - 'local-fallback' (default): bounded per-process in-memory counters.
 *    NOT globally shared — documented degradation, warns in logs.
 *  - 'fail-open': allow the request (no throttling) while Redis is down.
 *  - 'fail-closed': treat every request as blocked while Redis is down.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly fallback = new Map<string, FallbackEntry>();
  private lastFallbackWarnAt = 0;
  private readonly maxFallbackEntries = 10_000;

  constructor(private readonly redis: RedisService) {}

  private get failurePolicy(): ThrottleFailurePolicy {
    return this.redis.redisConfig.throttleFailure;
  }

  private hitKey(key: string, throttlerName: string): string {
    return `${this.redis.redisConfig.keyPrefix}ratelimit:${throttlerName}:${key}`;
  }

  private blockKey(key: string, throttlerName: string): string {
    return `${this.hitKey(key, throttlerName)}:block`;
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const client = this.redis.getClient();
    const connected = this.redis.connectionStatus === 'connected' && client;

    if (!connected) {
      return this.onRedisFailure(key, ttl, limit, blockDuration, throttlerName);
    }

    try {
      const ttlSec = Math.max(1, Math.ceil(ttl / 1000));
      const blockSec = Math.max(0, Math.ceil(blockDuration / 1000));
      const res = (await client.eval(
        INCREMENT_LUA,
        2,
        this.hitKey(key, throttlerName),
        this.blockKey(key, throttlerName),
        String(ttlSec),
        String(limit),
        String(blockSec),
      )) as number[];

      const [hits, timeToExpire, blocked, timeToBlockExpire] = res;
      return {
        totalHits: Number(hits),
        timeToExpire: Number(timeToExpire),
        isBlocked: Number(blocked) === 1,
        timeToBlockExpire: Number(timeToBlockExpire),
      };
    } catch (err) {
      this.logger.warn(`Redis throttler command failed: ${(err as Error).message}`);
      return this.onRedisFailure(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  private onRedisFailure(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    if (now - this.lastFallbackWarnAt > 60_000) {
      this.lastFallbackWarnAt = now;
      this.logger.warn(
        `Redis unavailable — throttle failure policy '${this.failurePolicy}' applied ` +
          `(per-process, NOT globally shared)`,
      );
    }

    if (this.failurePolicy === 'fail-open') {
      return { totalHits: 0, timeToExpire: Math.ceil(ttl / 1000), isBlocked: false, timeToBlockExpire: 0 };
    }
    if (this.failurePolicy === 'fail-closed') {
      return {
        totalHits: limit + 1,
        timeToExpire: Math.ceil(ttl / 1000),
        isBlocked: true,
        timeToBlockExpire: Math.max(1, Math.ceil((blockDuration || ttl) / 1000)),
      };
    }
    return this.localFallbackIncrement(key, ttl, limit, blockDuration, throttlerName);
  }

  /**
   * Bounded in-memory fixed window — last-resort degradation only.
   * Per-process: does NOT share limits across instances. Bounded to
   * maxFallbackEntries with opportunistic expiry sweep.
   */
  private localFallbackIncrement(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): ThrottlerStorageRecord {
    const mapKey = `${throttlerName}:${key}`;
    const now = Date.now();
    if (this.fallback.size >= this.maxFallbackEntries) {
      for (const [k, v] of this.fallback) {
        if (v.expiresAt <= now && v.blockExpiresAt <= now) this.fallback.delete(k);
      }
      if (this.fallback.size >= this.maxFallbackEntries) {
        // Hard bound: drop oldest-inserted entries (Map preserves order).
        const excess = this.fallback.size - this.maxFallbackEntries + 1;
        let i = 0;
        for (const k of this.fallback.keys()) {
          if (i++ >= excess) break;
          this.fallback.delete(k);
        }
      }
    }

    let e = this.fallback.get(mapKey);
    if (!e || e.expiresAt <= now) {
      e = { hits: 0, expiresAt: now + ttl, blockExpiresAt: 0 };
      this.fallback.set(mapKey, e);
    }
    const blocked = e.blockExpiresAt > now;
    if (!blocked) e.hits += 1;
    if (!blocked && limit > 0 && e.hits > limit && blockDuration > 0) {
      e.blockExpiresAt = now + blockDuration;
    }
    const timeToExpire = Math.max(0, Math.ceil((e.expiresAt - now) / 1000));
    const blockActive = e.blockExpiresAt > now;
    return {
      totalHits: e.hits,
      timeToExpire,
      isBlocked: blockActive,
      timeToBlockExpire: blockActive ? Math.ceil((e.blockExpiresAt - now) / 1000) : 0,
    };
  }
}
