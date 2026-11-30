/**
 * Redis environment configuration — pure parsing/validation, no I/O.
 * Mirrors the pool-config.ts convention used for Oracle.
 */

export type ThrottleFailurePolicy = 'local-fallback' | 'fail-open' | 'fail-closed';

export interface RedisConfig {
  enabled: boolean;
  /** Parsed REDIS_URL when provided (redis:// or rediss://). */
  url?: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  db: number;
  tls: boolean;
  connectTimeoutMs: number;
  commandTimeoutMs: number;
  /** Max reconnect attempts before giving up for this "session"; ioredis
   *  keeps retrying with backoff — this caps exponential growth. */
  maxRetries: number;
  keyPrefix: string;
  healthCheckEnabled: boolean;
  /** Behavior when Redis is enabled but a command fails. */
  throttleFailure: ThrottleFailurePolicy;
}

export const DEFAULT_REDIS_CONFIG: RedisConfig = {
  enabled: false,
  host: '127.0.0.1',
  port: 6379,
  db: 0,
  tls: false,
  connectTimeoutMs: 5000,
  commandTimeoutMs: 3000,
  maxRetries: 3,
  keyPrefix: 'nexbd:',
  healthCheckEnabled: true,
  throttleFailure: 'local-fallback',
};

const FAILURE_POLICIES: ThrottleFailurePolicy[] = ['local-fallback', 'fail-open', 'fail-closed'];

function intEnv(name: string, raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`Invalid ${name}="${raw}": must be an integer in [${min}, ${max}]`);
  }
  return n;
}

function boolEnv(name: string, raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === '') return fallback;
  const v = raw.toLowerCase();
  if (['true', '1', 'yes'].includes(v)) return true;
  if (['false', '0', 'no'].includes(v)) return false;
  throw new Error(`Invalid ${name}="${raw}": must be true/false`);
}

/**
 * REDIS_URL (redis://[:password@]host:port[/db] or rediss://) takes
 * precedence over discrete vars for connection fields it specifies.
 */
export function parseRedisConfig(env: NodeJS.ProcessEnv = process.env): RedisConfig {
  const cfg: RedisConfig = { ...DEFAULT_REDIS_CONFIG };

  cfg.enabled = boolEnv('REDIS_ENABLED', env.REDIS_ENABLED, false);
  cfg.tls = boolEnv('REDIS_TLS', env.REDIS_TLS, false);
  cfg.healthCheckEnabled = boolEnv('REDIS_HEALTH_CHECK_ENABLED', env.REDIS_HEALTH_CHECK_ENABLED, true);

  cfg.port = intEnv('REDIS_PORT', env.REDIS_PORT, 6379, 1, 65535);
  cfg.db = intEnv('REDIS_DB', env.REDIS_DB, 0, 0, 15);
  cfg.connectTimeoutMs = intEnv('REDIS_CONNECT_TIMEOUT_MS', env.REDIS_CONNECT_TIMEOUT_MS, 5000, 100, 600_000);
  cfg.commandTimeoutMs = intEnv('REDIS_COMMAND_TIMEOUT_MS', env.REDIS_COMMAND_TIMEOUT_MS, 3000, 100, 600_000);
  cfg.maxRetries = intEnv('REDIS_MAX_RETRIES', env.REDIS_MAX_RETRIES, 3, 0, 20);
  cfg.keyPrefix = (env.REDIS_KEY_PREFIX ?? 'nexbd:').trim() || 'nexbd:';

  const rawPolicy = (env.REDIS_THROTTLE_FAILURE ?? 'local-fallback').toLowerCase();
  if (!FAILURE_POLICIES.includes(rawPolicy as ThrottleFailurePolicy)) {
    throw new Error(
      `Invalid REDIS_THROTTLE_FAILURE="${rawPolicy}": must be one of ${FAILURE_POLICIES.join(', ')}`,
    );
  }
  cfg.throttleFailure = rawPolicy as ThrottleFailurePolicy;

  if (env.REDIS_HOST) cfg.host = env.REDIS_HOST;
  if (env.REDIS_USERNAME) cfg.username = env.REDIS_USERNAME;
  if (env.REDIS_PASSWORD) cfg.password = env.REDIS_PASSWORD;

  if (env.REDIS_URL) {
    let u: URL;
    try {
      u = new URL(env.REDIS_URL);
    } catch {
      throw new Error('Invalid REDIS_URL: not a parseable URL');
    }
    if (!['redis:', 'rediss:'].includes(u.protocol)) {
      throw new Error(`Invalid REDIS_URL protocol "${u.protocol}": must be redis:// or rediss://`);
    }
    cfg.url = env.REDIS_URL;
    cfg.tls = cfg.tls || u.protocol === 'rediss:';
    if (u.hostname) cfg.host = u.hostname;
    if (u.port) cfg.port = Number(u.port);
    if (u.username) cfg.username = decodeURIComponent(u.username);
    if (u.password) cfg.password = decodeURIComponent(u.password);
    const pathDb = u.pathname.replace(/^\//, '');
    if (pathDb !== '') {
      const db = Number(pathDb);
      if (!Number.isInteger(db) || db < 0 || db > 15) {
        throw new Error(`Invalid REDIS_URL db "${pathDb}": must be 0-15`);
      }
      cfg.db = db;
    }
  }

  return cfg;
}

/** Safe one-line description for logs — never includes credentials. */
export function describeRedisConfig(cfg: RedisConfig): string {
  const auth = cfg.username ? `user=${cfg.username}` : 'no-auth';
  return `enabled=${cfg.enabled} host=${cfg.host} port=${cfg.port} db=${cfg.db} ` +
    `tls=${cfg.tls} ${auth} prefix=${cfg.keyPrefix} failure=${cfg.throttleFailure}`;
}
