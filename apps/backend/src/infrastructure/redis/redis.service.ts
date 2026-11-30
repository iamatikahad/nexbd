import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { describeRedisConfig, parseRedisConfig, RedisConfig } from './redis.config';

export type RedisStatus = 'disabled' | 'connecting' | 'connected' | 'disconnected';

/**
 * Central Redis client. When REDIS_ENABLED=false the service is a safe
 * no-op: no connection is created and every operation reports 'disabled'.
 * The client is created once at startup and reused for the process
 * lifetime — never per-request.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client?: Redis;
  private status: RedisStatus = 'disabled';
  private lastErrorLogAt = 0;
  private config: RedisConfig;

  constructor(private readonly configService: ConfigService) {
    this.config = parseRedisConfig();
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get redisConfig(): RedisConfig {
    return this.config;
  }

  get connectionStatus(): RedisStatus {
    return this.status;
  }

  get healthCheckEnabled(): boolean {
    return this.config.healthCheckEnabled;
  }

  /** Raw client for infrastructure consumers (throttler storage). */
  getClient(): Redis | undefined {
    return this.client;
  }

  async onModuleInit() {
    if (!this.config.enabled) {
      this.logger.log('Redis disabled (REDIS_ENABLED=false) — using existing non-Redis behavior');
      return;
    }
    this.logger.log(`Redis connecting: ${describeRedisConfig(this.config)}`);
    this.status = 'connecting';

    const shared = {
      tls: this.config.tls ? {} : undefined,
      username: this.config.username,
      password: this.config.password,
      db: this.config.db,
      connectTimeout: this.config.connectTimeoutMs,
      commandTimeout: this.config.commandTimeoutMs,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => {
        // Bounded exponential backoff, capped at 30s; keeps retrying
        // forever at a slow cadence so recovery is automatic.
        const delay = Math.min(1000 * 2 ** Math.min(times, 5), 30_000);
        if (times > this.config.maxRetries * 10) {
          this.logger.warn(`Redis retry attempt ${times} — still backing off`);
        }
        return delay;
      },
      reconnectOnError: (err: Error) => {
        const target = ['READONLY', 'ECONNRESET', 'ETIMEDOUT'];
        return target.some((t) => err.message.includes(t));
      },
    };
    // REDIS_URL encodes host/port/auth/db; explicit fields supplement it.
    this.client = this.config.url
      ? new Redis(this.config.url, shared)
      : new Redis({ host: this.config.host, port: this.config.port, ...shared });

    const c = this.client;
    c.on('connect', () => this.logger.log('Redis TCP connected'));
    c.on('ready', () => {
      if (this.status !== 'connected') {
        this.logger.log(this.status === 'connecting' ? 'Redis ready' : 'Redis reconnected');
      }
      this.status = 'connected';
    });
    c.on('reconnecting', () => {
      this.status = 'connecting';
      this.logger.warn('Redis connection lost — reconnecting');
    });
    c.on('end', () => {
      this.status = 'disconnected';
    });
    c.on('error', (err: Error) => {
      // Throttle identical error spam; never log credentials (ioredis error
      // messages do not include the password).
      const now = Date.now();
      if (now - this.lastErrorLogAt > 10_000) {
        this.lastErrorLogAt = now;
        this.logger.warn(`Redis error: ${err.message}`);
      }
    });

    // Do not block startup on Redis: wait up to connectTimeout for 'ready',
    // then continue degraded if needed.
    await Promise.race([
      new Promise<void>((resolve) => c.once('ready', () => resolve())),
      new Promise<void>((resolve) => setTimeout(resolve, this.config.connectTimeoutMs + 1000)),
    ]);
    const status = this.status as RedisStatus;
    if (status !== 'connected') {
      this.logger.warn('Redis not ready at startup — continuing in degraded mode');
    }
  }

  /** Bounded health probe — never hangs health checks. */
  async healthCheck(timeoutMs = 1500): Promise<{ status: RedisStatus; latencyMs?: number; error?: string }> {
    if (!this.config.enabled) return { status: 'disabled' };
    const c = this.client;
    if (!c || this.status !== 'connected') return { status: 'disconnected' };
    const start = Date.now();
    try {
      await Promise.race([
        c.ping(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('ping timeout')), timeoutMs)),
      ]);
      return { status: 'connected', latencyMs: Date.now() - start };
    } catch (err) {
      return { status: 'disconnected', latencyMs: Date.now() - start, error: (err as Error).message };
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        await this.client.quit();
        this.logger.log('Redis connection closed');
      } catch {
        this.client.disconnect();
      }
      this.status = 'disabled';
    }
  }
}
