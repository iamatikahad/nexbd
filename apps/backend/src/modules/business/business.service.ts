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
export class BusinessService {
  constructor(private readonly oracle: OracleService) {}

  // ---------- business profiles ----------
  async registerBusiness(me: AuthUser, dto: Record<string, unknown>) {
    const existing = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM businesses WHERE owner_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    if (existing[0]) return existing[0];
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO businesses (id, owner_id, name, name_bn, business_type, description, address,
           district, upazila, phone, email, logo_media_id, status, created_at, updated_at)
         VALUES (businesses_seq.NEXTVAL, :owner, :name, :nameBn, :btype, :descr, :addr,
           :district, :upazila, :phone, :email, :logo, 'PENDING', SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          owner: me.id, name: dto.name, nameBn: dto.nameBn ?? null,
          btype: dto.businessType ?? null, descr: dto.description ?? null, addr: dto.address ?? null,
          district: dto.district ?? null, upazila: dto.upazila ?? null,
          phone: dto.phone ?? null, email: dto.email ?? null, logo: dto.logoMediaId ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async myBusiness(me: AuthUser): Promise<Record<string, any> | null> {
    const rows = await this.oracle.query(
      `SELECT * FROM businesses WHERE owner_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    if (rows[0]) return { ...(rows[0] as Record<string, any>), myRole: 'OWNER' };
    // Staff members get read access to the business they belong to.
    const staff = await this.oracle.query<{ business_id: number; staff_role: string }>(
      `SELECT s.business_id, s.staff_role FROM business_staff s
       JOIN businesses b ON b.id = s.business_id AND b.deleted_at IS NULL
       WHERE s.user_id = :u AND s.status = 'ACTIVE' FETCH FIRST 1 ROWS ONLY`,
      { u: me.id },
    );
    if (!staff[0]) return null;
    const biz = await this.oracle.query(
      `SELECT * FROM businesses WHERE id = :id`,
      { id: staff[0].business_id },
    );
    return biz[0] ? { ...(biz[0] as Record<string, any>), myRole: staff[0].staff_role } : null;
  }

  async listBusinesses(q?: string, district?: string) {
    const conds = [`b.deleted_at IS NULL`, `b.status = 'ACTIVE'`];
    const binds: Record<string, unknown> = {};
    if (q) { conds.push(`UPPER(b.name) LIKE UPPER(:q)`); binds.q = `%${q}%`; }
    if (district) { conds.push(`UPPER(b.district) = UPPER(:d)`); binds.d = district; }
    return this.oracle.query(
      `SELECT b.id, b.name, b.name_bn, b.business_type, b.district, b.upazila, b.phone,
              b.status, b.verified_at, b.logo_media_id, u.username AS owner_username
       FROM businesses b JOIN users u ON u.id = b.owner_id
       WHERE ${conds.join(' AND ')} ORDER BY b.id DESC FETCH FIRST 100 ROWS ONLY`,
      binds,
    );
  }

  async getBusiness(id: number) {
    const rows = await this.oracle.query(
      `SELECT b.*, u.username AS owner_username, u.display_name AS owner_name
       FROM businesses b JOIN users u ON u.id = b.owner_id
       WHERE b.id = :id AND b.deleted_at IS NULL`,
      { id },
    );
    if (!rows[0]) throw new NotFoundException('Business not found');
    return rows[0];
  }

  // ---------- advertisements ----------
  async createAd(me: AuthUser, dto: Record<string, unknown>) {
    const business = await this.myBusiness(me);
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO advertisements (id, advertiser_id, business_id, title, body, image_media_id,
           target_url, placement, budget_bdt, status, starts_at, ends_at, created_at)
         VALUES (advertisements_seq.NEXTVAL, :adv, :biz, :title, :body, :img,
           :url, :placement, :budget, 'PENDING_REVIEW', :starts, :ends, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          adv: me.id, biz: business ? (business as { id: number }).id : null,
          title: dto.title, body: dto.body ?? null, img: dto.imageMediaId ?? null,
          url: dto.targetUrl ?? null, placement: dto.placement ?? 'FEED',
          budget: dto.budgetBdt ?? null, starts: dto.startsAt ?? null, ends: dto.endsAt ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING_REVIEW' };
  }

  async myAds(me: AuthUser) {
    return this.oracle.query(
      `SELECT * FROM advertisements WHERE advertiser_id = :u ORDER BY id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
  }

  async analytics(me: AuthUser) {
    const business = await this.myBusiness(me);
    const bizId = business ? (business as { id: number }).id : null;
    const [ads, orders] = await Promise.all([
      this.oracle.query(
        `SELECT status, COUNT(*) AS cnt, NVL(SUM(spent_bdt),0) AS spent
         FROM advertisements WHERE advertiser_id = :u GROUP BY status`,
        { u: me.id },
      ),
      bizId
        ? this.oracle.query(
            `SELECT COUNT(*) AS orders, NVL(SUM(total_bdt),0) AS revenue
             FROM orders WHERE seller_id IN (
               SELECT id FROM sellers WHERE user_id = :u)`,
            { u: me.id },
          )
        : Promise.resolve([]),
    ]);
    return { ads, orders: orders[0] ?? null };
  }

  private async requireOwnedBusiness(me: AuthUser) {
    // Owner-only guard: myBusiness() also resolves staff memberships, so
    // management endpoints must check ownership explicitly.
    const rows = await this.oracle.query(
      `SELECT * FROM businesses WHERE owner_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    const b = rows[0];
    if (!b) throw new ForbiddenException('No business registered');
    return b as { id: number; name: string; status: string };
  }

  // ---------- QR ----------
  async businessQr(me: AuthUser) {
    const b = await this.requireOwnedBusiness(me);
    return {
      payload: JSON.stringify({ app: 'nexbd', type: 'business', id: b.id, name: b.name }),
      businessId: b.id,
      name: b.name,
    };
  }

  // ---------- staff ----------
  async addStaff(me: AuthUser, body: { userId: number; staffRole?: string }) {
    const b = await this.requireOwnedBusiness(me);
    const target = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE id = :u AND deleted_at IS NULL`, { u: body.userId });
    if (!target[0]) throw new NotFoundException('User not found');
    const role = (body.staffRole ?? 'STAFF').toUpperCase();
    // Oracle 12c rejects bind variables inside MERGE ... USING subqueries
    // (ORA-01745), so upsert with explicit select-then-write.
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM business_staff WHERE business_id = :bid AND user_id = :tuid`,
      { bid: b.id, tuid: body.userId });
    if (existing[0]) {
      await this.oracle.execute(
        `UPDATE business_staff SET staff_role = :role, status = 'ACTIVE' WHERE id = :id`,
        { role, id: existing[0].id });
    } else {
      await this.oracle.execute(
        `INSERT INTO business_staff (id, business_id, user_id, staff_role, status, created_at)
         VALUES (business_staff_seq.NEXTVAL, :bid, :tuid, :role, 'ACTIVE', SYSTIMESTAMP)`,
        { bid: b.id, tuid: body.userId, role });
    }
    return { added: true };
  }

  async listStaff(me: AuthUser) {
    const b = await this.requireOwnedBusiness(me);
    return this.oracle.query(
      `SELECT s.id, s.user_id, s.staff_role AS role, s.status, s.created_at AS createdAt,
              u.username, u.display_name, u.phone
       FROM business_staff s JOIN users u ON u.id = s.user_id
       WHERE s.business_id = :bid ORDER BY s.id`,
      { bid: b.id });
  }

  async removeStaff(me: AuthUser, staffId: number) {
    const b = await this.requireOwnedBusiness(me);
    await this.oracle.execute(
      `DELETE FROM business_staff WHERE id = :id AND business_id = :bid`, { id: staffId, bid: b.id });
    return { removed: true };
  }

  // ---------- customers ----------
  async listCustomers(me: AuthUser) {
    const b = await this.requireOwnedBusiness(me);
    return this.oracle.query(
      `SELECT c.id, c.total_orders AS totalOrders, c.total_spent_bdt AS totalSpentBdt,
              c.last_order_at AS lastOrderAt, c.created_at AS createdAt,
              u.username, u.display_name, u.phone
       FROM business_customers c JOIN users u ON u.id = c.user_id
       WHERE c.business_id = :bid ORDER BY c.total_spent_bdt DESC FETCH FIRST 200 ROWS ONLY`,
      { bid: b.id });
  }

  /** Record/update a customer interaction (called internally or via API). */
  async recordCustomer(businessId: number, userId: number, orderAmountBdt = 0) {
    await this.oracle.execute(
      `MERGE INTO business_customers c
       USING (SELECT :bid AS business_id, :tuid AS user_id FROM dual) x
       ON (c.business_id = x.business_id AND c.user_id = x.user_id)
       WHEN MATCHED THEN UPDATE SET c.total_orders = c.total_orders + 1,
            c.total_spent_bdt = c.total_spent_bdt + :amt, c.last_order_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (id, business_id, user_id, total_orders, total_spent_bdt, last_order_at, created_at)
            VALUES (business_customers_seq.NEXTVAL, :bid, :tuid, 1, :amt, SYSTIMESTAMP, SYSTIMESTAMP)`,
      { bid: businessId, tuid: userId, amt: orderAmountBdt });
  }
}
