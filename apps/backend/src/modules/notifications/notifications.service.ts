import { Injectable } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const PREF_KEYS = ['chat', 'social', 'payments', 'promotions', 'security'] as const;
type PrefKey = (typeof PREF_KEYS)[number];

@Injectable()
export class NotificationsService {
  constructor(
    private readonly oracle: OracleService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Internal: persist + push a notification. Respects user preferences. */
  async create(userId: number, type: string, title: string, body?: string, link?: string) {
    const prefCol = this.prefColumn(type);
    if (prefCol) {
      const prefs = await this.oracle.query<{ v: number }>(
        `SELECT ${prefCol} AS v FROM notification_preferences WHERE user_id = :u`,
        { u: userId },
      );
      if (prefs[0] && Number(prefs[0].v) === 0) return null; // in-app disabled
    }
    await this.oracle.execute(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (notifications_seq.NEXTVAL, :u, :type, :title, :body, :link, SYSTIMESTAMP)`,
      { u: userId, type, title, body: body ?? null, link: link ?? null },
    );
    const last = await this.oracle.query<{ id: number }>(
      `SELECT MAX(id) AS id FROM notifications WHERE user_id = :u`, { u: userId });
    const notif = { id: last[0]?.id, userId, type, title, body, link, isRead: false };
    this.realtime.emitToUser(userId, 'notification:new', notif);
    return notif;
  }

  private prefColumn(type: string): string | null {
    const t = type.toUpperCase();
    if (t.startsWith('CHAT') || t.startsWith('MESSAGE')) return 'chat';
    if (['POST','LIKE','COMMENT','FOLLOW','STORY','FRIEND'].some((p) => t.startsWith(p))) return 'social';
    if (['PAYMENT','ORDER','WALLET','REFUND'].some((p) => t.startsWith(p))) return 'payments';
    if (t.startsWith('PROMO')) return 'promotions';
    if (['SECURITY','LOGIN','OTP','TWO_FACTOR'].some((p) => t.startsWith(p))) return 'security';
    return null;
  }

  async list(me: AuthUser, opts: { unreadOnly?: boolean; limit?: number } = {}) {
    const limit = Math.min(opts.limit ?? 50, 100);
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, type, title, body, link, is_read AS isRead, created_at AS createdAt
       FROM notifications
       WHERE user_id = :u ${opts.unreadOnly ? 'AND is_read = 0' : ''}
       ORDER BY id DESC FETCH FIRST :lim ROWS ONLY`,
      { u: me.id, lim: limit },
    );
    const pick = (r: Record<string, unknown>, ...keys: string[]) =>
      keys.flatMap((k) => [r[k], r[k.toLowerCase()], r[k.toUpperCase()]]).find((v) => v !== undefined);
    return rows.map((r) => ({
      id: pick(r, 'id'), type: pick(r, 'type'), title: pick(r, 'title'), body: pick(r, 'body'),
      link: pick(r, 'link'), isRead: pick(r, 'isRead', 'isread', 'is_read'), createdAt: pick(r, 'createdAt', 'createdat'),
    }));
  }

  async unreadCount(me: AuthUser) {
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM notifications WHERE user_id = :u AND is_read = 0`, { u: me.id });
    return { count: Number(rows[0].c) };
  }

  async markRead(me: AuthUser, id: number) {
    await this.oracle.execute(
      `UPDATE notifications SET is_read = 1 WHERE id = :id AND user_id = :u`, { id, u: me.id });
    return { ok: true };
  }

  async markAllRead(me: AuthUser) {
    await this.oracle.execute(
      `UPDATE notifications SET is_read = 1 WHERE user_id = :u AND is_read = 0`, { u: me.id });
    return { ok: true };
  }

  async getPreferences(me: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT * FROM notification_preferences WHERE user_id = :u`, { u: me.id });
    if (!rows[0]) {
      await this.oracle.execute(
        `INSERT INTO notification_preferences (user_id) VALUES (:u)`, { u: me.id });
      return this.getPreferences(me);
    }
    const r = rows[0] as Record<string, unknown>;
    const prefs: Record<string, number> = {};
    for (const k of PREF_KEYS) prefs[k] = Number(r[k] ?? 1);
    return prefs;
  }

  async updatePreferences(me: AuthUser, body: Record<string, unknown>) {
    const sets: string[] = [];
    const binds: Record<string, unknown> = { u: me.id };
    for (const k of PREF_KEYS) {
      if (body[k] !== undefined) {
        sets.push(`${k} = :p_${k}`);
        binds[`p_${k}`] = body[k] ? 1 : 0;
      }
    }
    if (sets.length === 0) return this.getPreferences(me);
    await this.oracle.execute(
      `MERGE INTO notification_preferences p
       USING (SELECT :u AS user_id FROM dual) s ON (p.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET ${sets.join(', ')}, updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (user_id, ${PREF_KEYS.filter((k) => body[k] !== undefined).join(', ')}, updated_at)
            VALUES (:u, ${PREF_KEYS.filter((k) => body[k] !== undefined).map((k) => `:p_${k}`).join(', ')}, SYSTIMESTAMP)`,
      binds,
    );
    return this.getPreferences(me);
  }
}
