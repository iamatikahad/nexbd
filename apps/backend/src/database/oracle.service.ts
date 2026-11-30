import { Global, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as oracledb from 'oracledb';
import { parseOraclePoolConfig } from './pool-config';

// node-oracledb 6.x exposes fetch defaults only through its internal settings
// singleton; set OBJECT rows + CLOB-as-string globally for the whole app.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const driverSettings = require('oracledb/lib/settings.js');

export interface QueryOptions {
  /**
   * Per-statement round-trip timeout in milliseconds.
   * Implemented via Connection.callTimeout (node-oracledb 6.x, thin & thick).
   * On expiry the driver breaks the call and throws a call-timeout error
   * (NJS-123 / DPI-1067), surfaced as OracleTimeoutError.
   */
  timeoutMs?: number;
}

/** Distinguishable error for driver call-timeout (NJS-123 / DPI-1067). */
export class OracleTimeoutError extends Error {
  readonly code = 'ORACLE_QUERY_TIMEOUT';
  constructor(timeoutMs: number, cause?: unknown) {
    super(`Oracle query exceeded call timeout of ${timeoutMs} ms`);
    this.name = 'OracleTimeoutError';
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

function isCallTimeoutError(err: unknown): boolean {
  const e = err as { code?: string | number; message?: string };
  return (
    e?.code === 123 || // NJS-123 ERR_CALL_TIMEOUT_EXCEEDED (thin)
    e?.code === 'DPI-1067' || // thick-mode equivalent
    /call timeout/i.test(e?.message ?? '')
  );
}

/** Oracle returns unquoted column names in UPPERCASE; normalize to lowercase. */
function lowerRowKeys(rows: unknown): unknown {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) return row;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
      out[k.toLowerCase()] = v;
    }
    return out;
  });
}

@Injectable()
export class OracleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OracleService.name);
  private pool!: oracledb.Pool;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    driverSettings.outFormat = oracledb.OUT_FORMAT_OBJECT;
    driverSettings.fetchAsString = [oracledb.CLOB, oracledb.NCLOB];
    driverSettings.createFetchTypeMap(driverSettings.fetchAsString, driverSettings.fetchAsBuffer);

    const libDir = this.config.get<string>('ORACLE_CLIENT_LIB_DIR');
    if (libDir) {
      try {
        oracledb.initOracleClient({ libDir });
        this.logger.log(`Oracle Client initialized (thick mode): ${libDir}`);
      } catch (err) {
        this.logger.warn(`initOracleClient failed, falling back to thin mode: ${(err as Error).message}`);
      }
    }
    const poolCfg = parseOraclePoolConfig();
    this.poolCfg = poolCfg;
    this.pool = await oracledb.createPool({
      user: this.config.getOrThrow<string>('ORACLE_USER'),
      password: this.config.getOrThrow<string>('ORACLE_PASSWORD'),
      connectString: this.config.getOrThrow<string>('ORACLE_CONNECT_STRING'),
      poolMin: poolCfg.poolMin,
      poolMax: poolCfg.poolMax,
      poolIncrement: poolCfg.poolIncrement,
      poolTimeout: poolCfg.poolTimeout,
      poolPingInterval: poolCfg.poolPingInterval,
      queueTimeout: 30000,
      poolAttributes: { enableStatistics: poolCfg.enableStatistics },
    });
    this.logger.log(
      `Oracle connection pool created (min=${poolCfg.poolMin} max=${poolCfg.poolMax} ` +
        `increment=${poolCfg.poolIncrement} idleTimeout=${poolCfg.poolTimeout}s ` +
        `pingInterval=${poolCfg.poolPingInterval}s ceiling=${poolCfg.poolMaxCeiling})`,
    );
    this.statsTimer = setInterval(() => this.logPoolStats(), 60_000);
    this.statsTimer.unref?.();
  }

  private poolCfg!: ReturnType<typeof parseOraclePoolConfig>;
  private statsTimer?: NodeJS.Timeout;

  private async logPoolStats() {
    try {
      const stats = this.getPoolStatsRaw();
      if (!stats) return;
      const s = stats as Record<string, number>;
      const inUse = Number(s.connectionsInUse ?? 0);
      const open = Number(s.connectionsOpen ?? 0);
      const max = Number(s.poolMax ?? this.poolCfg.poolMax);
      const utilization = max > 0 ? Math.round((inUse / max) * 100) : 0;
      const avgQueue = Number(s.averageTimeInQueue ?? 0);
      const log = utilization >= 80 || avgQueue > 500 ? this.logger.warn : this.logger.debug;
      log.call(this.logger,
        `pool stats: inUse=${inUse}/${max} open=${open} util=${utilization}% ` +
        `queueLen=${s.currentQueueLength ?? 0} avgQueueMs=${Math.round(avgQueue)} ` +
        `enqueued=${s.requestsEnqueued ?? 0} timeouts=${s.requestTimeouts ?? 0}`,
      );
    } catch {
      // Stats are best-effort; never let them break the app.
    }
  }

  private getPoolStatsRaw(): Record<string, unknown> | null {
    return (this.pool as unknown as { getStatistics?: () => Record<string, unknown> | null })
      ?.getStatistics?.() ?? null;
  }

  /** Sanitized pool stats for internal monitoring — never exposes user/connectString. */
  getPoolStats(): Record<string, number> | null {
    try {
      const stats = this.getPoolStatsRaw();
      if (!stats) return null;
      const s = stats as Record<string, unknown>;
      const pick = (k: string) => Number(s[k] ?? 0);
      return {
        connectionsInUse: pick('connectionsInUse'),
        connectionsOpen: pick('connectionsOpen'),
        poolMin: pick('poolMin'),
        poolMax: pick('poolMax'),
        currentQueueLength: pick('currentQueueLength'),
        maximumQueueLength: pick('maximumQueueLength'),
        requestsEnqueued: pick('requestsEnqueued'),
        requestsDequeued: pick('requestsDequeued'),
        failedRequests: pick('failedRequests'),
        requestTimeouts: pick('requestTimeouts'),
        averageTimeInQueueMs: Math.round(pick('averageTimeInQueue')),
        maximumTimeInQueueMs: pick('maximumTimeInQueue'),
      };
    } catch {
      return null;
    }
  }

  async onModuleDestroy() {
    if (this.statsTimer) clearInterval(this.statsTimer);
    if (this.pool) {
      await this.pool.close(10);
      this.logger.log('Oracle connection pool closed');
    }
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    let conn: oracledb.Connection | undefined;
    try {
      conn = await this.pool.getConnection();
      await conn.execute('SELECT 1 AS ok FROM dual', [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return { ok: true, latencyMs: Date.now() - start };
    } catch (err) {
      this.logger.error(`Oracle health check failed: ${(err as Error).message}`);
      return { ok: false, latencyMs: Date.now() - start, error: (err as Error).message };
    } finally {
      if (conn) await conn.close();
    }
  }

  /**
   * The DB charset is WE8MSWIN1252; implicit string binds are transcoded to it
   * client-side, corrupting Bengali/emoji even for national columns. National
   * columns are NVARCHAR2/NCLOB (migration 010), so bind every string as
   * DB_TYPE_NVARCHAR: ASCII binds convert implicitly into VARCHAR2 columns,
   * and Unicode binds land correctly in national columns.
   */
  private nationalizeBinds(binds: Record<string, unknown> | unknown[] | undefined): unknown {
    if (!binds || typeof binds !== 'object') return binds;
    const fix = (v: unknown): unknown => {
      if (typeof v === 'string') return { val: v, type: oracledb.DB_TYPE_NVARCHAR };
      return v;
    };
    if (Array.isArray(binds)) return binds.map(fix);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(binds)) {
      out[k] = v !== null && typeof v === 'object' && 'val' in (v as object) ? v : fix(v);
    }
    return out;
  }

  /**
   * Apply Connection.callTimeout for the duration of fn, then restore the
   * previous value so pooled connections never leak a timeout to the next
   * borrower. callTimeout is a per-round-trip limit (ms); 0 = disabled.
   */
  private async withCallTimeout<T>(
    conn: oracledb.Connection,
    timeoutMs: number | undefined,
    fn: () => Promise<T>,
  ): Promise<T> {
    if (timeoutMs === undefined || timeoutMs === null || timeoutMs <= 0) return fn();
    if (!Number.isInteger(timeoutMs)) {
      throw new Error(`Invalid timeoutMs=${timeoutMs}: must be a positive integer`);
    }
    const prev = conn.callTimeout;
    conn.callTimeout = timeoutMs;
    try {
      return await fn();
    } catch (err) {
      if (isCallTimeoutError(err)) throw new OracleTimeoutError(timeoutMs, err);
      throw err;
    } finally {
      try {
        conn.callTimeout = prev ?? 0;
      } catch {
        // Connection may already be broken — it is closed/released anyway.
      }
    }
  }

  /** Strip OracleService-only options before handing opts to conn.execute. */
  private driverOpts(opts: QueryOptions): Record<string, unknown> {
    const { timeoutMs: _t, ...rest } = opts ?? {};
    return rest;
  }

  /** Run a parameterized SELECT. Never concatenate user input into SQL. */
  async query<T = Record<string, unknown>>(
    sql: string,
    binds: Record<string, unknown> | unknown[] = {},
    opts: QueryOptions = {},
  ): Promise<T[]> {
    let conn: oracledb.Connection | undefined;
    try {
      conn = await this.pool.getConnection();
      const result = await this.withCallTimeout<oracledb.Result<T>>(conn, opts.timeoutMs, () =>
        conn!.execute<T>(sql, this.nationalizeBinds(binds) as never, {
          outFormat: oracledb.OUT_FORMAT_OBJECT,
          ...this.driverOpts(opts),
        }) as Promise<oracledb.Result<T>>,
      );
      return (lowerRowKeys(result.rows) ?? []) as T[];
    } finally {
      if (conn) await conn.close();
    }
  }

  /** Run a parameterized INSERT/UPDATE/DELETE. Returns rows affected. */
  async execute(
    sql: string,
    binds: Record<string, unknown> | unknown[] = {},
    opts: QueryOptions = {},
  ): Promise<number> {
    let conn: oracledb.Connection | undefined;
    try {
      conn = await this.pool.getConnection();
      const result = await this.withCallTimeout<oracledb.Result<unknown>>(conn, opts.timeoutMs, () =>
        conn!.execute(sql, this.nationalizeBinds(binds) as never, {
          autoCommit: true,
          ...this.driverOpts(opts),
        }) as Promise<oracledb.Result<unknown>>,
      );
      return result.rowsAffected ?? 0;
    } finally {
      if (conn) await conn.close();
    }
  }

  /** Run fn inside a transaction; commits on success, rolls back on error. */
  async transaction<T>(fn: (conn: oracledb.Connection) => Promise<T>): Promise<T> {
    let conn: oracledb.Connection | undefined;
    try {
      conn = await this.getConnection();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      if (conn) {
        try {
          await conn.rollback();
        } catch (rollbackErr) {
          this.logger.error(`Rollback failed: ${(rollbackErr as Error).message}`);
        }
      }
      throw err;
    } finally {
      if (conn) await conn.close();
    }
  }

  /**
   * Returns a pooled connection whose execute() defaults to OUT_FORMAT_OBJECT
   * and CLOB-as-string fetching, so services can read rows as objects.
   */
  async getConnection(): Promise<oracledb.Connection> {
    const conn = await this.pool.getConnection();
    const rawExecute = conn.execute.bind(conn);
    const wrapped = conn as oracledb.Connection & {
      execute: (...args: unknown[]) => Promise<oracledb.Result<unknown>>;
    };
    wrapped.execute = async (sql: string, binds?: unknown, opts?: Record<string, unknown>) => {
      const { timeoutMs, ...driverOpts } = (opts ?? {}) as QueryOptions & Record<string, unknown>;
      const result = (await this.withCallTimeout(conn, timeoutMs, () =>
        rawExecute(sql, this.nationalizeBinds(binds as never) as never, {
          outFormat: oracledb.OUT_FORMAT_OBJECT,
          fetchAsString: [oracledb.CLOB, oracledb.NCLOB],
          ...driverOpts,
        }),
      )) as oracledb.Result<unknown>;
      if (result && Array.isArray(result.rows)) {
        result.rows = lowerRowKeys(result.rows) as unknown[];
      }
      // node-oracledb returns scalar OUT binds wrapped in single-element arrays
      if (result?.outBinds) {
        for (const key of Object.keys(result.outBinds)) {
          const v = result.outBinds[key];
          if (Array.isArray(v) && v.length === 1) result.outBinds[key] = v[0];
        }
      }
      return result;
    };
    return conn;
  }
}
