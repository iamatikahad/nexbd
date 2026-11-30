import { Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// oracledb is hoisted to the workspace root; its types don't resolve from here.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const oracledb: any = require('oracledb');

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const TOKEN_CACHE = join(__dirname, '.token-cache.json');
const TOKEN_TTL_MS = 10 * 60 * 1000;

function readTokenCache(): Record<string, { accessToken: string; refreshToken: string; userId: number; at: number }> {
  try { return JSON.parse(readFileSync(TOKEN_CACHE, 'utf-8')); } catch { return {}; }
}

function writeTokenCache(c: Record<string, { accessToken: string; refreshToken: string; userId: number; at: number }>) {
  try { writeFileSync(TOKEN_CACHE, JSON.stringify(c)); } catch { /* non-fatal */ }
}

/** Log in via the real API and inject tokens into localStorage before app JS runs.
 *  Tokens are cached on disk (10 min) so the suite doesn't trip the login rate limit. */
export async function loginAs(page: Page, identifier: string, password: string) {
  const cache = readTokenCache();
  const hit = cache[identifier];
  let accessToken: string, refreshToken: string, userId: number;
  if (hit && Date.now() - hit.at < TOKEN_TTL_MS) {
    accessToken = hit.accessToken; refreshToken = hit.refreshToken; userId = hit.userId;
  } else {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const json = await res.json();
    if (!json.success) throw new Error(`login failed: ${JSON.stringify(json)}`);
    accessToken = json.data.accessToken; refreshToken = json.data.refreshToken;
    userId = json.data.userId;
    cache[identifier] = { accessToken, refreshToken, userId, at: Date.now() };
    writeTokenCache(cache);
  }
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('nexbd_access', a);
    localStorage.setItem('nexbd_refresh', r);
  }, [accessToken, refreshToken]);
  return { accessToken, refreshToken, userId };
}

/** Inject already-obtained tokens without hitting the (rate-limited) login API again. */
export async function injectAuth(page: Page, accessToken: string, refreshToken: string) {
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('nexbd_access', a);
    localStorage.setItem('nexbd_refresh', r);
  }, [accessToken, refreshToken]);
}

export async function api(token: string, method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

// ---- Direct Oracle access for DB-level assertions ----

let pool: any = null;

function env(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const txt = readFileSync(join(__dirname, '../../../.env'), 'utf-8');
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].trim();
    }
  } catch { /* env vars may already be set */ }
  return { ...out, ...process.env } as Record<string, string>;
}

export async function dbQuery<T = Record<string, unknown>>(sql: string, binds: Record<string, unknown> = {}): Promise<T[]> {
  const e = env();
  if (!pool) {
    pool = await oracledb.createPool({
      user: e.ORACLE_USER || 'NEXBD',
      password: e.ORACLE_PASSWORD || '',
      connectString: e.ORACLE_CONNECT_STRING || 'localhost:1521/MNC',
      poolMin: 0,
      poolMax: 2,
      poolIncrement: 1,
    });
  }
  const conn = await pool.getConnection();
  try {
    const r = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
      fetchAsString: [oracledb.CLOB, oracledb.NCLOB],
    });
    // Oracle returns UPPERCASE column names — normalize to lowercase.
    return ((r.rows as Record<string, unknown>[]) ?? []).map((row) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) out[k.toLowerCase()] = v;
      return out as T;
    });
  } finally {
    await conn.close();
  }
}
