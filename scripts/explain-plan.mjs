#!/usr/bin/env node
/**
 * Read-only execution-plan audit for NexBD's top queries.
 *
 * Runs EXPLAIN PLAN FOR <sql> + DBMS_XPLAN.DISPLAY for a curated list of
 * high-traffic queries, then prints the plans. Never executes the queries
 * themselves and never modifies schema or data.
 *
 * Usage:
 *   node scripts/explain-plan.mjs            # all queries
 *   node scripts/explain-plan.mjs feed chat  # subset by name
 *
 * Credentials are read from apps/backend/.env (ORACLE_USER /
 * ORACLE_PASSWORD / ORACLE_CONNECT_STRING). Nothing is printed that
 * contains credentials.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import oracledb from 'oracledb';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = [join(root, 'apps', 'backend', '.env'), join(root, '.env')]
  .find((p) => existsSync(p));
if (!envPath) {
  console.error('No .env found (checked apps/backend/.env and repo root .env).');
  process.exit(1);
}
for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

// Curated top-10 hot queries. Bind values are placeholders — EXPLAIN PLAN
// only needs syntactically valid binds, not real data.
const QUERIES = {
  feed: {
    sql: `SELECT p.id FROM posts p JOIN users u ON u.id = p.author_id
          WHERE p.is_deleted = 0 AND p.id < NVL(:cursor, 999999999999)
            AND (p.visibility = 'PUBLIC' OR p.author_id = :me)
          ORDER BY p.id DESC FETCH FIRST :lim ROWS ONLY`,
    binds: { cursor: 100, me: 1, lim: 20 },
  },
  chatMessages: {
    sql: `SELECT m.id FROM messages m
          WHERE m.conversation_id = :cid AND m.is_deleted = 0
            AND m.id NOT IN (SELECT message_id FROM message_deletions WHERE user_id = :me)
          ORDER BY m.id DESC FETCH FIRST :lim ROWS ONLY`,
    binds: { cid: 1, me: 1, lim: 50 },
  },
  conversations: {
    sql: `SELECT c.id FROM conversations c
          JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = :me`,
    binds: { me: 1 },
  },
  donorSearch: {
    sql: `SELECT d.id FROM blood_donors d
          WHERE d.status = 'ACTIVE' AND d.blood_group = :bg AND d.district_id = :dist
          ORDER BY d.last_donated_at FETCH FIRST :lim ROWS ONLY`,
    binds: { bg: 'O+', dist: 1, lim: 20 },
  },
  notifications: {
    sql: `SELECT n.id FROM notifications n WHERE n.user_id = :u ORDER BY n.id DESC FETCH FIRST 20 ROWS ONLY`,
    binds: { u: 1 },
  },
  products: {
    sql: `SELECT p.id FROM products p WHERE p.status = 'ACTIVE' ORDER BY p.id DESC FETCH FIRST 20 ROWS ONLY`,
    binds: {},
  },
  orders: {
    sql: `SELECT o.id FROM orders o WHERE o.buyer_id = :u ORDER BY o.created_at DESC FETCH FIRST 20 ROWS ONLY`,
    binds: { u: 1 },
  },
  friends: {
    sql: `SELECT f.friend_id FROM friendships f WHERE f.user_id = :u AND f.status = 'ACCEPTED'`,
    binds: { u: 1 },
  },
  walletTxns: {
    sql: `SELECT t.id FROM wallet_transactions t WHERE t.wallet_user_id = :u ORDER BY t.id DESC FETCH FIRST 20 ROWS ONLY`,
    binds: { u: 1 },
  },
  videosFeed: {
    sql: `SELECT v.id FROM videos v WHERE v.status = 'PUBLISHED' ORDER BY v.created_at DESC FETCH FIRST 20 ROWS ONLY`,
    binds: {},
  },
};

const filter = process.argv.slice(2);
const names = filter.length ? filter : Object.keys(QUERIES);

let pool;
try {
  pool = await oracledb.createPool({
    user: process.env.ORACLE_USER,
    password: process.env.ORACLE_PASSWORD,
    connectString: process.env.ORACLE_CONNECT_STRING,
    poolMin: 1,
    poolMax: 2,
    poolIncrement: 1,
  });
  const conn = await pool.getConnection();
  try {
    for (const name of names) {
      const q = QUERIES[name];
      if (!q) { console.log(`\n### ${name}: unknown query, skipped`); continue; }
      console.log(`\n${'='.repeat(72)}\n### ${name}\n${'='.repeat(72)}`);
      try {
        await conn.execute(`EXPLAIN PLAN FOR ${q.sql}`, q.binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
        const plan = await conn.execute(
          `SELECT PLAN_TABLE_OUTPUT FROM TABLE(DBMS_XPLAN.DISPLAY(format=>'TYPICAL'))`,
          [], { outFormat: oracledb.OUT_FORMAT_OBJECT },
        );
        for (const row of plan.rows ?? []) console.log(Object.values(row)[0] ?? '');
      } catch (err) {
        console.log(`EXPLAIN PLAN failed: ${err.message}`);
      }
    }
  } finally {
    await conn.close();
  }
} finally {
  if (pool) await pool.close(5);
}
