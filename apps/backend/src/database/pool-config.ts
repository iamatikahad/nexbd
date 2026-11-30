/**
 * Environment-driven Oracle pool configuration.
 * Pure functions — no I/O — so they are unit-testable without a database.
 */

export interface OraclePoolConfig {
  poolMin: number;
  poolMax: number;
  poolIncrement: number;
  /** Idle connection reap timeout, seconds (driver unit). */
  poolTimeout: number;
  /** Pool ping interval, seconds; 0 = disabled (driver unit). */
  poolPingInterval: number;
  /** Safety ceiling for poolMax regardless of env input. */
  poolMaxCeiling: number;
  /** Enable driver pool statistics (needed for getStatistics()). */
  enableStatistics: boolean;
}

export const DEFAULT_POOL_CONFIG: OraclePoolConfig = {
  poolMin: 1,
  poolMax: 10,
  poolIncrement: 1,
  poolTimeout: 60,
  poolPingInterval: 0,
  poolMaxCeiling: 100,
  enableStatistics: true,
};

const ENV_MAP: Record<keyof OraclePoolConfig, string> = {
  poolMin: 'ORACLE_POOL_MIN',
  poolMax: 'ORACLE_POOL_MAX',
  poolIncrement: 'ORACLE_POOL_INCREMENT',
  poolTimeout: 'ORACLE_POOL_TIMEOUT',
  poolPingInterval: 'ORACLE_POOL_PING_INTERVAL',
  poolMaxCeiling: 'ORACLE_POOL_MAX_CEILING',
  enableStatistics: 'ORACLE_POOL_STATISTICS',
};

function parseIntEnv(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`Invalid ${name}="${raw}": must be a non-negative integer`);
  }
  return n;
}

/**
 * Parse and validate pool settings from environment variables.
 * Throws on invalid values so Nest fails fast at startup instead of
 * running with a silently broken pool.
 */
export function parseOraclePoolConfig(
  env: NodeJS.ProcessEnv = process.env,
): OraclePoolConfig {
  const cfg: OraclePoolConfig = { ...DEFAULT_POOL_CONFIG };
  for (const key of Object.keys(ENV_MAP) as (keyof OraclePoolConfig)[]) {
    const envName = ENV_MAP[key];
    if (key === 'enableStatistics') {
      const raw = env[envName];
      if (raw !== undefined && raw !== '') {
        if (!['true', 'false', '1', '0'].includes(raw.toLowerCase())) {
          throw new Error(`Invalid ${envName}="${raw}": must be true/false`);
        }
        cfg[key] = ['true', '1'].includes(raw.toLowerCase());
      }
      continue;
    }
    (cfg as unknown as Record<string, number>)[key] = parseIntEnv(envName, env[envName], cfg[key]);
  }

  if (cfg.poolMin < 1) {
    throw new Error(`Invalid ORACLE_POOL_MIN=${cfg.poolMin}: must be >= 1`);
  }
  if (cfg.poolMax < cfg.poolMin) {
    throw new Error(
      `Invalid ORACLE_POOL_MAX=${cfg.poolMax}: must be >= ORACLE_POOL_MIN=${cfg.poolMin}`,
    );
  }
  if (cfg.poolMax > cfg.poolMaxCeiling) {
    throw new Error(
      `Invalid ORACLE_POOL_MAX=${cfg.poolMax}: exceeds safety ceiling ORACLE_POOL_MAX_CEILING=${cfg.poolMaxCeiling}`,
    );
  }
  if (cfg.poolIncrement < 1) {
    throw new Error(`Invalid ORACLE_POOL_INCREMENT=${cfg.poolIncrement}: must be >= 1`);
  }
  return cfg;
}
