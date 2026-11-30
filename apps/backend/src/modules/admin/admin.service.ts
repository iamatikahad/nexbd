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
export class AdminService {
  constructor(private readonly oracle: OracleService) {}

  private requireAdmin(me: AuthUser) {
    if (!me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Admin access required');
    }
  }

  // ---------- dashboard stats ----------
  async stats(me: AuthUser) {
    this.requireAdmin(me);
    const q = async (sql: string) => (await this.oracle.query<{ c: number }>(sql, {}))[0]?.c ?? 0;
    const [
      users, activeUsers, sellers, pendingSellers, restaurants, pendingRestaurants,
      products, orders, payments, openReports, pendingMiniApps, pendingAds, businesses,
    ] = await Promise.all([
      q(`SELECT COUNT(*) c FROM users WHERE deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM users WHERE status='ACTIVE' AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM sellers WHERE deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM sellers WHERE status='PENDING' AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM restaurants WHERE deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM restaurants WHERE status='PENDING' AND deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM products WHERE deleted_at IS NULL`),
      q(`SELECT COUNT(*) c FROM orders`),
      q(`SELECT COUNT(*) c FROM payments WHERE status='PAID'`),
      q(`SELECT COUNT(*) c FROM user_reports WHERE status='OPEN'`),
      q(`SELECT COUNT(*) c FROM mini_apps WHERE status='PENDING_REVIEW'`),
      q(`SELECT COUNT(*) c FROM advertisements WHERE status='PENDING_REVIEW'`),
      q(`SELECT COUNT(*) c FROM businesses WHERE deleted_at IS NULL`),
    ]);
    return {
      users: { total: users, active: activeUsers }, sellers: { total: sellers, pending: pendingSellers },
      restaurants: { total: restaurants, pending: pendingRestaurants }, products,
      orders, paymentsPaid: payments, openReports, pendingMiniApps, pendingAds, businesses,
    };
  }

  // ---------- user management ----------
  async listUsers(me: AuthUser, q?: string, status?: string, limit = 50, offset = 0) {
    this.requireAdmin(me);
    const lim = Math.min(Math.max(limit, 1), 100);
    const off = Math.max(offset, 0);
    const conds = [`u.deleted_at IS NULL`];
    const binds: Record<string, unknown> = { lim, off };
    if (q) {
      conds.push(`(UPPER(u.username) LIKE UPPER(:q) OR UPPER(u.display_name) LIKE UPPER(:q) OR u.phone LIKE :q2 OR u.email LIKE :q2)`);
      binds.q = `%${q}%`; binds.q2 = `%${q}%`;
    }
    if (status) { conds.push(`u.status = :status`); binds.status = status; }
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.phone, u.email, u.status, u.created_at,
              (SELECT LISTAGG(r.code, ',') WITHIN GROUP (ORDER BY r.code)
               FROM user_roles ur JOIN roles r ON r.id = ur.role_id
               WHERE ur.user_id = u.id AND ur.deleted_at IS NULL) AS roles
       FROM users u WHERE ${conds.join(' AND ')}
       ORDER BY u.id DESC OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`,
      binds,
    );
  }

  async setUserStatus(me: AuthUser, userId: number, status: string) {
    this.requireAdmin(me);
    if (userId === me.id) throw new BadRequestException('Cannot change your own status');
    const allowed = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'];
    if (!allowed.includes(status)) throw new BadRequestException('Invalid status');
    const n = await this.oracle.execute(
      `UPDATE users SET status = :status, updated_at = SYSTIMESTAMP
       WHERE id = :id AND deleted_at IS NULL`,
      { status, id: userId },
    );
    if (n === 0) throw new NotFoundException('User not found');
    await this.audit(me.id, 'USER_STATUS_CHANGE', 'USER', userId, { status });
    return { id: userId, status };
  }

  async assignRole(me: AuthUser, userId: number, roleCode: string) {
    this.requireAdmin(me);
    if (!me.roles.includes('SUPER_ADMIN') && roleCode === 'SUPER_ADMIN') {
      throw new ForbiddenException('Only super admin can grant SUPER_ADMIN');
    }
    const role = await this.oracle.query<{ id: number }>(
      `SELECT id FROM roles WHERE code = :code`,
      { code: roleCode },
    );
    if (!role[0]) throw new NotFoundException('Role not found');
    await this.oracle.execute(
      `MERGE INTO user_roles ur
       USING (SELECT :usr AS user_id, :rid AS role_id FROM dual) s
       ON (ur.user_id = s.user_id AND ur.role_id = s.role_id)
       WHEN MATCHED THEN UPDATE SET ur.deleted_at = NULL
       WHEN NOT MATCHED THEN INSERT (id, user_id, role_id, created_at)
            VALUES (user_roles_seq.NEXTVAL, :usr, :rid, SYSTIMESTAMP)`,
      { usr: userId, rid: role[0].id },
    );
    await this.audit(me.id, 'ROLE_ASSIGN', 'USER', userId, { role: roleCode });
    return { userId, role: roleCode };
  }

  async removeRole(me: AuthUser, userId: number, roleCode: string) {
    this.requireAdmin(me);
    await this.oracle.execute(
      `UPDATE user_roles SET deleted_at = SYSTIMESTAMP
       WHERE user_id = :usr AND deleted_at IS NULL
         AND role_id = (SELECT id FROM roles WHERE code = :code)`,
      { usr: userId, code: roleCode },
    );
    return { removed: true };
  }

  // ---------- reports & moderation ----------
  async listReports(me: AuthUser, status?: string) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT r.*, ru.display_name AS reporter_name, tu.display_name AS target_name
       FROM user_reports r
       JOIN users ru ON ru.id = r.reporter_id
       LEFT JOIN users tu ON tu.id = r.target_id AND r.target_type = 'USER'
       WHERE (:status IS NULL OR r.status = :status)
       ORDER BY r.id DESC FETCH FIRST 200 ROWS ONLY`,
      { status: status ?? null },
    );
  }

  async resolveReport(me: AuthUser, reportId: number, status: string, note?: string) {
    this.requireAdmin(me);
    if (!['RESOLVED', 'DISMISSED', 'ACTION_TAKEN'].includes(status)) {
      throw new BadRequestException('Invalid resolution status');
    }
    const n = await this.oracle.execute(
      `UPDATE user_reports SET status = :status, resolved_by = :by, resolved_at = SYSTIMESTAMP,
         resolution_note = :note WHERE id = :id AND status = 'OPEN'`,
      { status, by: me.id, note: note ?? null, id: reportId },
    );
    if (n === 0) throw new NotFoundException('Open report not found');
    await this.audit(me.id, 'REPORT_RESOLVE', 'REPORT', reportId, { status });
    return { resolved: true };
  }

  async moderationQueue(me: AuthUser) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT * FROM content_moderation WHERE status = 'PENDING' ORDER BY id DESC FETCH FIRST 200 ROWS ONLY`,
    );
  }

  async reviewContent(me: AuthUser, moderationId: number, action: 'APPROVED' | 'REJECTED', note?: string) {
    this.requireAdmin(me);
    const n = await this.oracle.execute(
      `UPDATE content_moderation SET status = :action, reviewed_by = :by, reviewed_at = SYSTIMESTAMP
       WHERE id = :id AND status = 'PENDING'`,
      { action, by: me.id, id: moderationId },
    );
    if (n === 0) throw new NotFoundException('Pending item not found');
    return { reviewed: true };
  }

  // ---------- approvals ----------
  async setEntityStatus(
    me: AuthUser,
    entity: 'sellers' | 'restaurants' | 'businesses' | 'drivers' | 'delivery_partners',
    id: number,
    status: string,
  ) {
    this.requireAdmin(me);
    const allowed: Record<string, string[]> = {
      sellers: ['ACTIVE', 'SUSPENDED', 'REJECTED'],
      restaurants: ['ACTIVE', 'SUSPENDED', 'REJECTED'],
      businesses: ['ACTIVE', 'SUSPENDED', 'REJECTED'],
      drivers: ['ACTIVE', 'SUSPENDED', 'REJECTED'],
      delivery_partners: ['ACTIVE', 'SUSPENDED', 'REJECTED'],
    };
    if (!allowed[entity]?.includes(status)) throw new BadRequestException('Invalid status');
    const n = await this.oracle.execute(
      `UPDATE ${entity} SET status = :status,
         ${entity === 'sellers' || entity === 'businesses' ? 'verified_at = CASE WHEN :status = \'ACTIVE\' THEN SYSTIMESTAMP ELSE verified_at END,' : ''}
         updated_at = SYSTIMESTAMP WHERE id = :id`,
      { status, id },
    );
    if (n === 0) throw new NotFoundException(`${entity} not found`);
    await this.audit(me.id, 'ENTITY_STATUS', entity.toUpperCase(), id, { status });
    return { id, status };
  }

  async listPending(me: AuthUser, entity: 'sellers' | 'restaurants' | 'businesses' | 'drivers' | 'delivery_partners') {
    this.requireAdmin(me);
    return this.oracle.query(`SELECT * FROM ${entity} WHERE status = 'PENDING' ORDER BY id DESC FETCH FIRST 200 ROWS ONLY`);
  }

  async listPendingMiniApps(me: AuthUser) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT m.id, m.name, m.name_bn, m.description, m.category, m.version, m.entry_url,
              m.developer_id, u.username AS developer_username, m.created_at
       FROM mini_apps m JOIN users u ON u.id = m.developer_id
       WHERE m.status = 'PENDING_REVIEW' ORDER BY m.id DESC FETCH FIRST 200 ROWS ONLY`,
    );
  }

  async listPendingAds(me: AuthUser) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT a.id, a.title, a.body, a.placement, a.budget_bdt, a.advertiser_id, a.business_id,
              a.starts_at, a.ends_at, a.created_at, u.username AS advertiser_username
       FROM advertisements a JOIN users u ON u.id = a.advertiser_id
       WHERE a.status = 'PENDING_REVIEW' ORDER BY a.id DESC FETCH FIRST 200 ROWS ONLY`,
    );
  }

  async reviewMiniApp(me: AuthUser, appId: number, action: 'PUBLISHED' | 'REJECTED', note?: string) {
    this.requireAdmin(me);
    const n = await this.oracle.execute(
      `UPDATE mini_apps SET status = :status, reviewed_by = :by, reviewed_at = SYSTIMESTAMP,
         review_note = :note, updated_at = SYSTIMESTAMP
       WHERE id = :id AND status = 'PENDING_REVIEW'`,
      { status: action, by: me.id, note: note ?? null, id: appId },
    );
    if (n === 0) throw new NotFoundException('Pending mini app not found');
    return { status: action };
  }

  async reviewAd(me: AuthUser, adId: number, action: 'ACTIVE' | 'REJECTED', note?: string) {
    this.requireAdmin(me);
    const n = await this.oracle.execute(
      `UPDATE advertisements SET status = :status, reviewed_by = :by, reviewed_at = SYSTIMESTAMP
       WHERE id = :id AND status = 'PENDING_REVIEW'`,
      { status: action, by: me.id, id: adId },
    );
    if (n === 0) throw new NotFoundException('Pending ad not found');
    return { status: action };
  }

  // ---------- audit ----------
  async auditLogs(me: AuthUser, entityType?: string, entityId?: number, limit = 100) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT a.*, u.username AS actor_username, u.display_name AS actor_name
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE (:etype IS NULL OR a.entity_type = :etype)
         AND (:eid IS NULL OR a.entity_id = :eid)
       ORDER BY a.id DESC FETCH FIRST :lim ROWS ONLY`,
      { etype: entityType ?? null, eid: entityId ?? null, lim: Math.min(limit, 500) },
    );
  }

  // ---------- system configuration ----------
  async getConfig(me: AuthUser) {
    this.requireAdmin(me);
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT config_key AS key, config_value AS value, description, updated_at AS updatedAt FROM system_config ORDER BY config_key`);
    const pick = (r: Record<string, unknown>, ...keys: string[]) =>
      keys.flatMap((k) => [r[k], r[k.toLowerCase()], r[k.toUpperCase()]]).find((v) => v !== undefined);
    return rows.map((r) => ({
      key: pick(r, 'key'), value: pick(r, 'value'), description: pick(r, 'description'),
      updatedAt: pick(r, 'updatedAt', 'updatedat'),
    }));
  }

  async setConfig(me: AuthUser, key: string, value: string, description?: string) {
    this.requireAdmin(me);
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(key)) throw new BadRequestException('Invalid config key');
    await this.oracle.execute(
      `MERGE INTO system_config c USING (SELECT :k AS config_key FROM dual) x ON (c.config_key = x.config_key)
       WHEN MATCHED THEN UPDATE SET c.config_value = :v, c.description = NVL(:d, c.description),
            c.updated_by = :by, c.updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (config_key, config_value, description, updated_by, updated_at)
            VALUES (:k, :v, :d, :by, SYSTIMESTAMP)`,
      { k: key, v: value, d: description ?? null, by: me.id });
    await this.audit(me.id, 'CONFIG_SET', 'system_config', 0, { key });
    return { key, value };
  }

  // ---------- fraud signals ----------
  async fraudOverview(me: AuthUser) {
    this.requireAdmin(me);
    const [invalidCallbacks, failedPayments, suspendedUsers, pendingVerifications, openTickets] = await Promise.all([
      this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM payment_callbacks WHERE signature_valid = 0`, {}),
      this.oracle.query<{ c: number; total: number }>(
        `SELECT COUNT(*) AS c, NVL(SUM(amount_bdt),0) AS total FROM payments WHERE status = 'FAILED'`, {}),
      this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM users WHERE status IN ('SUSPENDED','DEACTIVATED')`, {}),
      this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM user_verifications WHERE status = 'PENDING'`, {}),
      this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM support_tickets WHERE status IN ('OPEN','IN_PROGRESS')`, {}),
    ]);
    const suspiciousPayments = await this.oracle.query(
      `SELECT p.id, p.payment_number AS paymentNumber, p.amount_bdt AS amountBdt, p.status,
              p.created_at AS createdAt, u.username AS payer
       FROM payments p JOIN users u ON u.id = p.payer_id
       WHERE p.status = 'FAILED' ORDER BY p.id DESC FETCH FIRST 20 ROWS ONLY`, {});
    const pick = (r: Record<string, unknown>, ...keys: string[]) =>
      keys.flatMap((k) => [r[k], r[k.toLowerCase()], r[k.toUpperCase()]]).find((v) => v !== undefined);
    return {
      invalidCallbackCount: Number((invalidCallbacks[0] as Record<string, unknown>).c ?? (invalidCallbacks[0] as Record<string, unknown>).C),
      failedPayments: {
        count: Number((failedPayments[0] as Record<string, unknown>).c ?? (failedPayments[0] as Record<string, unknown>).C),
        totalBdt: Number((failedPayments[0] as Record<string, unknown>).total ?? (failedPayments[0] as Record<string, unknown>).TOTAL),
      },
      suspendedUsers: Number((suspendedUsers[0] as Record<string, unknown>).c ?? (suspendedUsers[0] as Record<string, unknown>).C),
      pendingVerifications: Number((pendingVerifications[0] as Record<string, unknown>).c ?? (pendingVerifications[0] as Record<string, unknown>).C),
      openTickets: Number((openTickets[0] as Record<string, unknown>).c ?? (openTickets[0] as Record<string, unknown>).C),
      recentFailedPayments: suspiciousPayments.map((p) => {
        const r = p as Record<string, unknown>;
        return {
          id: pick(r, 'id'), status: pick(r, 'status'), payer: pick(r, 'payer'),
          paymentNumber: pick(r, 'paymentNumber', 'paymentnumber', 'payment_number'),
          amountBdt: pick(r, 'amountBdt', 'amountbdt', 'amount_bdt'),
          createdAt: pick(r, 'createdAt', 'createdat', 'created_at'),
        };
      }),
    };
  }

  // ---------- platform analytics ----------
  async platformAnalytics(me: AuthUser) {
    this.requireAdmin(me);
    const [users, posts, orders, payments, rides, messages] = await Promise.all([
      this.oracle.query<{ total: number; new7d: number }>(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN created_at >= SYSDATE - 7 THEN 1 ELSE 0 END) AS new7d
         FROM users WHERE deleted_at IS NULL`, {}),
      this.oracle.query<{ c: number }>(`SELECT COUNT(*) AS c FROM posts WHERE is_deleted = 0`, {}),
      this.oracle.query<{ c: number; gmv: number }>(
        `SELECT COUNT(*) AS c, NVL(SUM(total_bdt),0) AS gmv FROM orders WHERE status != 'CANCELLED'`, {}),
      this.oracle.query<{ c: number; volume: number }>(
        `SELECT COUNT(*) AS c, NVL(SUM(amount_bdt),0) AS volume FROM payments WHERE status = 'PAID'`, {}),
      this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM rides WHERE status = 'COMPLETED'`, {}),
      this.oracle.query<{ c: number }>(`SELECT COUNT(*) AS c FROM messages`, {}),
    ]);
    const signupsByDay = await this.oracle.query(
      `SELECT TRUNC(created_at) AS day, COUNT(*) AS cnt FROM users
       WHERE created_at >= SYSDATE - 30 GROUP BY TRUNC(created_at) ORDER BY day`, {});
    return {
      users: { total: Number(users[0].total), newLast7d: Number(users[0].new7d ?? 0) },
      posts: Number(posts[0].c),
      orders: { count: Number(orders[0].c), gmvBdt: Number(orders[0].gmv) },
      payments: { paidCount: Number(payments[0].c), paidVolumeBdt: Number(payments[0].volume) },
      completedRides: Number(rides[0].c),
      messages: Number(messages[0].c),
      signupsByDay,
    };
  }

  private async audit(actorId: number, action: string, entityType: string, entityId: number, details: unknown) {
    await this.oracle.execute(
      `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, details, created_at)
       VALUES (audit_logs_seq.NEXTVAL, :actor, :action, :etype, :eid, :details, SYSTIMESTAMP)`,
      { actor: actorId, action, etype: entityType, eid: entityId, details: JSON.stringify(details) },
    );
  }
}
