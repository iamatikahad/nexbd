import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

function sha256(s: string) {
  return createHash('sha256').update(s).digest('hex');
}

/** AES-256-GCM encrypt/decrypt webhook signing secrets at rest. */
function secretKey(config: ConfigService) {
  return createHash('sha256').update(config.getOrThrow<string>('JWT_ACCESS_SECRET')).digest();
}
function encryptSecret(plain: string, config: ConfigService) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', secretKey(config), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `${iv.toString('hex')}.${c.getAuthTag().toString('hex')}.${enc.toString('hex')}`;
}
export function decryptSecret(stored: string, config: ConfigService) {
  const [iv, tag, data] = stored.split('.');
  const d = createDecipheriv('aes-256-gcm', secretKey(config), Buffer.from(iv, 'hex'));
  d.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([d.update(Buffer.from(data, 'hex')), d.final()]).toString('utf8');
}

@Injectable()
export class DevplatformService {
  constructor(
    private readonly oracle: OracleService,
    private readonly config: ConfigService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- apps ----------
  async myApps(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, name, description, status, created_at AS createdAt
       FROM api_apps WHERE owner_id = :u ORDER BY id DESC`,
      { u: me.id });
  }

  async createApp(me: AuthUser, dto: { name: string; description?: string }) {
    if (!dto.name?.trim()) throw new BadRequestException('name required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO api_apps (id, owner_id, name, description, status, created_at)
         VALUES (api_apps_seq.NEXTVAL, :u, :n, :d, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { u: me.id, n: dto.name.trim().slice(0, 200), d: dto.description ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  private async requireApp(me: AuthUser, appId: number) {
    const rows = await this.oracle.query<{ id: number; owner_id: number }>(
      `SELECT id, owner_id FROM api_apps WHERE id = :id`, { id: appId });
    const app = rows[0];
    if (!app) throw new NotFoundException('App not found');
    if (Number(app.owner_id) !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your app');
    return app;
  }

  // ---------- api keys ----------
  async listKeys(me: AuthUser, appId: number) {
    await this.requireApp(me, appId);
    return this.oracle.query(
      `SELECT id, name, key_prefix AS keyPrefix, scopes, status, last_used_at AS lastUsedAt, created_at AS createdAt
       FROM api_keys WHERE app_id = :aid ORDER BY id DESC`,
      { aid: appId });
  }

  /** Returns the plaintext key ONCE — only the sha256 hash is stored. */
  async createKey(me: AuthUser, appId: number, dto: { name: string; scopes?: string[] }) {
    await this.requireApp(me, appId);
    if (!dto.name?.trim()) throw new BadRequestException('name required');
    const plaintext = `nbd_live_${randomBytes(24).toString('hex')}`;
    const prefix = plaintext.slice(0, 16);
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO api_keys (id, app_id, name, key_prefix, key_hash, scopes, status, created_at)
         VALUES (api_keys_seq.NEXTVAL, :aid, :n, :p, :h, :s, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          aid: appId, n: dto.name.trim().slice(0, 200), p: prefix, h: sha256(plaintext),
          s: dto.scopes?.length ? JSON.stringify(dto.scopes) : null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, key: plaintext, warning: 'Store this key now — it will not be shown again.' };
  }

  async revokeKey(me: AuthUser, appId: number, keyId: number) {
    await this.requireApp(me, appId);
    const n = await this.oracle.execute(
      `UPDATE api_keys SET status = 'REVOKED' WHERE id = :id AND app_id = :aid`,
      { id: keyId, aid: appId });
    if (!n) throw new NotFoundException('Key not found');
    return { id: keyId, status: 'REVOKED' };
  }

  // ---------- webhooks ----------
  async listWebhooks(me: AuthUser, appId: number) {
    await this.requireApp(me, appId);
    return this.oracle.query(
      `SELECT id, url, events, status, created_at AS createdAt
       FROM webhooks WHERE app_id = :aid ORDER BY id DESC`,
      { aid: appId });
  }

  async createWebhook(me: AuthUser, appId: number, dto: { url: string; events?: string[] }) {
    await this.requireApp(me, appId);
    if (!dto.url || !/^https?:\/\//.test(dto.url)) throw new BadRequestException('Valid http(s) url required');
    const secret = randomBytes(24).toString('hex');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO webhooks (id, app_id, url, events, secret_hash, status, created_at)
         VALUES (webhooks_seq.NEXTVAL, :aid, :url, :ev, :sh, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          aid: appId, url: dto.url.slice(0, 500),
          ev: dto.events?.length ? JSON.stringify(dto.events) : null,
          sh: encryptSecret(secret, this.config),
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, secret, warning: 'Store this signing secret now — it signs delivery payloads.' };
  }

  async deleteWebhook(me: AuthUser, appId: number, webhookId: number) {
    await this.requireApp(me, appId);
    const n = await this.oracle.execute(
      `DELETE FROM webhooks WHERE id = :id AND app_id = :aid`, { id: webhookId, aid: appId });
    if (!n) throw new NotFoundException('Webhook not found');
    return { deleted: true };
  }

  // ---------- usage ----------
  async usage(me: AuthUser, appId: number) {
    await this.requireApp(me, appId);
    return this.oracle.query(
      `SELECT u.usage_date AS usageDate, u.endpoint, SUM(u.request_count) AS requestCount
       FROM api_usage_daily u JOIN api_keys k ON k.id = u.api_key_id
       WHERE k.app_id = :aid
       GROUP BY u.usage_date, u.endpoint ORDER BY u.usage_date DESC, requestCount DESC
       FETCH FIRST 200 ROWS ONLY`,
      { aid: appId });
  }
}
