import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class MiniAppsService {
  constructor(private readonly oracle: OracleService) {}

  async directory(q?: string, category?: string) {
    const conds = [`m.status = 'PUBLISHED'`];
    const binds: Record<string, unknown> = {};
    if (q) { conds.push(`(UPPER(m.name) LIKE UPPER(:q) OR UPPER(m.description) LIKE UPPER(:q))`); binds.q = `%${q}%`; }
    if (category) { conds.push(`UPPER(m.category) = UPPER(:cat)`); binds.cat = category; }
    return this.oracle.query(
      `SELECT m.id, m.name, m.name_bn, m.description, m.category, m.icon_media_id,
              m.version, m.install_count, m.rating_avg, u.username AS developer_username
       FROM mini_apps m JOIN users u ON u.id = m.developer_id
       WHERE ${conds.join(' AND ')} ORDER BY m.install_count DESC, m.id DESC
       FETCH FIRST 100 ROWS ONLY`,
      binds,
    );
  }

  async getMiniApp(id: number) {
    const rows = await this.oracle.query(
      `SELECT m.*, u.username AS developer_username, u.display_name AS developer_name
       FROM mini_apps m JOIN users u ON u.id = m.developer_id WHERE m.id = :id`,
      { id },
    );
    if (!rows[0]) throw new NotFoundException('Mini app not found');
    return rows[0];
  }

  async createApp(me: AuthUser, dto: Record<string, unknown>) {
    if (!dto.name || !dto.entryUrl) throw new BadRequestException('name and entryUrl required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO mini_apps (id, developer_id, name, name_bn, description, icon_media_id,
           category, entry_url, permissions, status, version, created_at, updated_at)
         VALUES (mini_apps_seq.NEXTVAL, :dev, :name, :nameBn, :descr, :icon,
           :cat, :entry, :perms, 'DRAFT', :ver, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          dev: me.id, name: dto.name, nameBn: dto.nameBn ?? null, descr: dto.description ?? null,
          icon: dto.iconMediaId ?? null, cat: dto.category ?? null, entry: dto.entryUrl,
          perms: dto.permissions ? JSON.stringify(dto.permissions) : null,
          ver: dto.version ?? '1.0.0',
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'DRAFT' };
  }

  async myApps(me: AuthUser) {
    return this.oracle.query(
      `SELECT * FROM mini_apps WHERE developer_id = :u ORDER BY id DESC`,
      { u: me.id },
    );
  }

  async submitForReview(me: AuthUser, appId: number) {
    const app = await this.getOwnedApp(me, appId);
    if (app.status !== 'DRAFT' && app.status !== 'REJECTED') {
      throw new BadRequestException(`Cannot submit from status ${app.status}`);
    }
    await this.oracle.execute(
      `UPDATE mini_apps SET status = 'PENDING_REVIEW', submitted_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { id: appId },
    );
    return { status: 'PENDING_REVIEW' };
  }

  async install(me: AuthUser, appId: number) {
    const app = await this.getMiniApp(appId);
    if (app.status !== 'PUBLISHED') throw new BadRequestException('App not available');
    await this.oracle.execute(
      `MERGE INTO mini_app_installs i
       USING (SELECT :aid AS mini_app_id, :usr AS user_id FROM dual) s
       ON (i.mini_app_id = s.mini_app_id AND i.user_id = s.user_id)
       WHEN NOT MATCHED THEN INSERT (id, mini_app_id, user_id, created_at)
            VALUES (mini_app_installs_seq.NEXTVAL, :aid, :usr, SYSTIMESTAMP)`,
      { aid: appId, usr: me.id },
    );
    await this.oracle.execute(
      `UPDATE mini_apps SET install_count = install_count + 1 WHERE id = :id`,
      { id: appId },
    );
    return { installed: true };
  }

  async myInstalls(me: AuthUser) {
    return this.oracle.query(
      `SELECT m.id, m.name, m.name_bn, m.description, m.category, m.icon_media_id,
              m.entry_url, m.version, i.created_at AS installed_at
       FROM mini_app_installs i JOIN mini_apps m ON m.id = i.mini_app_id
       WHERE i.user_id = :u AND m.status = 'PUBLISHED'
       ORDER BY i.id DESC`,
      { u: me.id },
    );
  }

  async trackEvent(me: AuthUser, appId: number, eventType: string, metadata?: unknown) {
    await this.oracle.execute(
      `INSERT INTO mini_app_analytics (id, mini_app_id, event_type, user_id, metadata, created_at)
       VALUES (mini_app_analytics_seq.NEXTVAL, :aid, :etype, :usr, :meta, SYSTIMESTAMP)`,
      { aid: appId, etype: eventType, usr: me.id, meta: metadata ? JSON.stringify(metadata) : null },
    );
    return { tracked: true };
  }

  async appAnalytics(me: AuthUser, appId: number) {
    await this.getOwnedApp(me, appId);
    return this.oracle.query(
      `SELECT event_type, COUNT(*) AS count FROM mini_app_analytics
       WHERE mini_app_id = :aid GROUP BY event_type ORDER BY count DESC`,
      { aid: appId },
    );
  }

  // ---------- reviews ----------
  async addReview(me: AuthUser, appId: number, dto: { rating: number; review?: string }) {
    if (!dto.rating || dto.rating < 0.5 || dto.rating > 5) {
      throw new BadRequestException('Rating must be 0.5-5');
    }
    await this.getMiniApp(appId);
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM mini_app_reviews WHERE mini_app_id = :a AND user_id = :u`, { a: appId, u: me.id });
    if (existing[0]) {
      await this.oracle.execute(
        `UPDATE mini_app_reviews SET rating = :r, review = :rv WHERE id = :id`,
        { r: dto.rating, rv: dto.review ?? null, id: existing[0].id });
      return { id: existing[0].id, updated: true };
    }
    await this.oracle.execute(
      `INSERT INTO mini_app_reviews (id, mini_app_id, user_id, rating, review, created_at)
       VALUES (mini_app_reviews_seq.NEXTVAL, :a, :u, :r, :rv, SYSTIMESTAMP)`,
      { a: appId, u: me.id, r: dto.rating, rv: dto.review ?? null });
    return { created: true };
  }

  reviews(appId: number) {
    return this.oracle.query(
      `SELECT r.id, r.rating, r.review, r.created_at AS createdAt, u.username, u.display_name
       FROM mini_app_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.mini_app_id = :a ORDER BY r.id DESC FETCH FIRST 100 ROWS ONLY`,
      { a: appId });
  }

  // ---------- favorites ----------
  async toggleFavorite(me: AuthUser, appId: number) {
    await this.getMiniApp(appId);
    const existing = await this.oracle.query<{ user_id: number }>(
      `SELECT user_id FROM mini_app_favorites WHERE user_id = :u AND mini_app_id = :a`,
      { u: me.id, a: appId });
    if (existing[0]) {
      await this.oracle.execute(
        `DELETE FROM mini_app_favorites WHERE user_id = :u AND mini_app_id = :a`, { u: me.id, a: appId });
      return { favorite: false };
    }
    await this.oracle.execute(
      `INSERT INTO mini_app_favorites (user_id, mini_app_id, created_at) VALUES (:u, :a, SYSTIMESTAMP)`,
      { u: me.id, a: appId });
    return { favorite: true };
  }

  favorites(me: AuthUser) {
    return this.oracle.query(
      `SELECT ma.*, f.created_at AS favoritedAt
       FROM mini_app_favorites f JOIN mini_apps ma ON ma.id = f.mini_app_id
       WHERE f.user_id = :u ORDER BY f.created_at DESC`,
      { u: me.id });
  }

  private async getOwnedApp(me: AuthUser, appId: number) {
    const app = await this.getMiniApp(appId);
    if (Number(app.developer_id) !== me.id && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Not your app');
    }
    return app;
  }
}
