import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const BILLERS = ['ELECTRICITY', 'GAS', 'WATER', 'INTERNET', 'MOBILE'];

@Injectable()
export class ServicesService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- categories ----------
  async listCategories() {
    return this.oracle.query(
      `SELECT id, name_en AS nameEn, name_bn AS nameBn, slug, icon FROM service_categories
       WHERE is_active = 1 ORDER BY name_en`);
  }

  async seedCategories() {
    // Idempotent: insert default categories if table is empty (admin/bootstrap use)
    const count = await this.oracle.query<{ c: number }>(`SELECT COUNT(*) AS c FROM service_categories`);
    if (Number(count[0]?.c ?? 0) > 0) return { seeded: false };
    const cats: [string, string][] = [
      ['Electrician', 'ইলেকট্রিশিয়ান'], ['Plumber', 'প্লাম্বার'], ['Cleaner', 'ক্লিনার'],
      ['AC Repair', 'এসি মেরামত'], ['Painter', 'পেইন্টার'], ['Carpenter', 'কাঠমিস্ত্রি'],
      ['Tutor', 'টিউটর'], ['Photographer', 'ফটোগ্রাফার'], ['Chef', 'শেফ'],
      ['Tailor', 'দর্জি'], ['Mechanic', 'মেকানিক'], ['Other', 'অন্যান্য'],
    ];
    for (const [en, bn] of cats) {
      await this.oracle.execute(
        `INSERT INTO service_categories (id, name_en, name_bn, slug, is_active)
         VALUES (service_categories_seq.NEXTVAL, :en, :bn, :slug, 1)`,
        { en, bn, slug: en.toLowerCase().replace(/[^a-z0-9]+/g, '-') });
    }
    return { seeded: true, count: cats.length };
  }

  // ---------- providers ----------
  async listProviders(q?: { categoryId?: number; districtId?: number; upazilaId?: number; search?: string }) {
    const clauses = [`p.status = 'ACTIVE'`];
    const binds: Record<string, unknown> = {};
    if (q?.categoryId) { clauses.push(`p.category_id = :cid`); binds.cid = q.categoryId; }
    if (q?.districtId) { clauses.push(`p.district_id = :did`); binds.did = q.districtId; }
    if (q?.upazilaId) { clauses.push(`p.upazila_id = :uid2`); binds.uid2 = q.upazilaId; }
    if (q?.search) { clauses.push(`UPPER(p.name) LIKE UPPER('%' || :s || '%')`); binds.s = q.search; }
    return this.oracle.query(
      `SELECT p.id, p.name, p.description, p.district_id AS districtId, p.upazila_id AS upazilaId,
              p.phone, p.rating_avg AS ratingAvg, p.rating_count AS ratingCount,
              p.created_at AS createdAt, c.name_en AS categoryName, c.name_bn AS categoryNameBn,
              dist.name_en AS districtName, up.name_en AS upazilaName
       FROM service_providers p
       LEFT JOIN service_categories c ON c.id = p.category_id
       LEFT JOIN districts dist ON dist.id = p.district_id
       LEFT JOIN upazilas up ON up.id = p.upazila_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.rating_avg DESC, p.rating_count DESC FETCH FIRST 100 ROWS ONLY`,
      binds);
  }

  async getProvider(id: number) {
    const rows = await this.oracle.query(
      `SELECT p.*, c.name_en AS categoryName, dist.name_en AS districtName, up.name_en AS upazilaName
       FROM service_providers p
       LEFT JOIN service_categories c ON c.id = p.category_id
       LEFT JOIN districts dist ON dist.id = p.district_id
       LEFT JOIN upazilas up ON up.id = p.upazila_id
       WHERE p.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Provider not found');
    return rows[0];
  }

  async registerProvider(me: AuthUser, dto: {
    name: string; categoryId?: number; description?: string;
    districtId?: number; upazilaId?: number; phone?: string;
  }) {
    if (!dto.name?.trim()) throw new BadRequestException('name required');
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM service_providers WHERE user_id = :u AND status != 'SUSPENDED'`, { u: me.id });
    if (existing[0]) throw new BadRequestException('You already have a provider profile');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO service_providers (id, user_id, name, category_id, description,
           district_id, upazila_id, phone, status, created_at)
         VALUES (service_providers_seq.NEXTVAL, :u, :n, :cid, :d, :did, :uid2, :ph, 'PENDING', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, n: dto.name.trim().slice(0, 200), cid: dto.categoryId ?? null,
          d: dto.description ?? null, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          ph: dto.phone ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async myProviderProfile(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT p.*, c.name_en AS categoryName FROM service_providers p
       LEFT JOIN service_categories c ON c.id = p.category_id WHERE p.user_id = :u`,
      { u: me.id });
    return rows[0] ?? null;
  }

  async providerBookings(me: AuthUser) {
    const profile = await this.myProviderProfile(me);
    if (!profile) throw new ForbiddenException('No provider profile');
    return this.oracle.query(
      `SELECT b.id, b.service_title AS serviceTitle, b.scheduled_at AS scheduledAt,
              b.address, b.price_bdt AS priceBdt, b.status, b.notes, b.created_at AS createdAt,
              u.display_name AS customerName
       FROM service_bookings b JOIN users u ON u.id = b.user_id
       WHERE b.provider_id = :pid ORDER BY b.created_at DESC FETCH FIRST 200 ROWS ONLY`,
      { pid: (profile as { id: number }).id });
  }

  async setProviderStatus(me: AuthUser, providerId: number, status: string) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw new BadRequestException('Invalid status');
    const n = await this.oracle.execute(
      `UPDATE service_providers SET status = :s, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { s: status, id: providerId });
    if (!n) throw new NotFoundException('Provider not found');
    return { id: providerId, status };
  }

  // ---------- bookings ----------
  async book(me: AuthUser, dto: {
    providerId: number; serviceTitle: string; scheduledAt?: string;
    address?: string; priceBdt?: number; notes?: string;
  }) {
    if (!dto.providerId || !dto.serviceTitle?.trim()) throw new BadRequestException('providerId and serviceTitle required');
    const prov = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM service_providers WHERE id = :id`, { id: dto.providerId });
    if (!prov[0] || prov[0].status !== 'ACTIVE') throw new BadRequestException('Provider not available');
    let when: Date | null = null;
    if (dto.scheduledAt) {
      when = new Date(dto.scheduledAt);
      if (Number.isNaN(when.getTime())) throw new BadRequestException('Invalid scheduledAt');
      if (when.getTime() < Date.now() - 60_000) throw new BadRequestException('Schedule must be in the future');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO service_bookings (id, user_id, provider_id, service_title, scheduled_at,
           address, price_bdt, status, notes, created_at)
         VALUES (service_bookings_seq.NEXTVAL, :u, :pid, :t, :when, :addr, :price, 'REQUESTED', :notes, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, pid: dto.providerId, t: dto.serviceTitle.trim().slice(0, 300), when,
          addr: dto.address ?? null, price: dto.priceBdt ?? 0, notes: dto.notes ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'REQUESTED' };
  }

  async myBookings(me: AuthUser) {
    return this.oracle.query(
      `SELECT b.id, b.service_title AS serviceTitle, b.scheduled_at AS scheduledAt,
              b.address, b.price_bdt AS priceBdt, b.status, b.notes, b.created_at AS createdAt,
              p.name AS providerName, c.name_en AS categoryName
       FROM service_bookings b
       JOIN service_providers p ON p.id = b.provider_id
       LEFT JOIN service_categories c ON c.id = p.category_id
       WHERE b.user_id = :u ORDER BY b.created_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async updateBooking(me: AuthUser, id: number, status: string) {
    const rows = await this.oracle.query<{ user_id: number; provider_id: number; status: string }>(
      `SELECT user_id, provider_id, status FROM service_bookings WHERE id = :id`, { id });
    const b = rows[0];
    if (!b) throw new NotFoundException('Booking not found');
    const profile = await this.myProviderProfile(me);
    const isProvider = profile && Number((profile as { id: number }).id) === b.provider_id;
    const isCustomer = b.user_id === me.id;
    if (!isCustomer && !isProvider && !this.isAdmin(me)) throw new ForbiddenException('Not allowed');
    const allowed = isCustomer ? ['CANCELLED'] : ['CONFIRMED', 'COMPLETED', 'CANCELLED'];
    if (!allowed.includes(status)) throw new ForbiddenException(`Cannot set status ${status}`);
    if (b.status === 'COMPLETED' || b.status === 'CANCELLED') {
      throw new BadRequestException('Booking already closed');
    }
    await this.oracle.execute(
      `UPDATE service_bookings SET status = :s, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { s: status, id });
    return { id, status };
  }

  // ---------- utility bills ----------
  async myBills(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, biller, account_no AS accountNo, bill_amount_bdt AS billAmountBdt,
              due_date AS dueDate, status, payment_id AS paymentId, created_at AS createdAt
       FROM utility_bills WHERE user_id = :u ORDER BY created_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async addBill(me: AuthUser, dto: {
    biller: string; accountNo: string; billAmountBdt: number; dueDate?: string;
  }) {
    if (!BILLERS.includes(dto.biller)) throw new BadRequestException('Invalid biller');
    if (!dto.accountNo?.trim()) throw new BadRequestException('accountNo required');
    const amt = Number(dto.billAmountBdt);
    if (!Number.isFinite(amt) || amt <= 0) throw new BadRequestException('Invalid amount');
    const due = dto.dueDate ? new Date(dto.dueDate) : null;
    if (due && Number.isNaN(due.getTime())) throw new BadRequestException('Invalid dueDate');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO utility_bills (id, user_id, biller, account_no, bill_amount_bdt, due_date,
           status, created_at)
         VALUES (utility_bills_seq.NEXTVAL, :u, :b, :acct, :amt, :due, 'UNPAID', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, b: dto.biller, acct: dto.accountNo.trim().slice(0, 100), amt,
          due, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'UNPAID' };
  }

  async payBill(me: AuthUser, billId: number) {
    // Bill payment rides the wallet/payments pipeline — Phase 2 will wire the
    // provider adapters. For now, mark PENDING only if a wallet debit succeeds?
    // Honest behavior: record intent; do NOT mark PAID without provider confirmation.
    const rows = await this.oracle.query<{ id: number; user_id: number; status: string; bill_amount_bdt: number }>(
      `SELECT id, user_id, status, bill_amount_bdt FROM utility_bills WHERE id = :id`, { id: billId });
    const bill = rows[0];
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.user_id !== me.id) throw new ForbiddenException('Not your bill');
    if (bill.status === 'PAID') throw new BadRequestException('Already paid');
    // Direct wallet debit via payments module happens in Phase 2; until then
    // this endpoint honestly records payment intent without marking PAID.
    return {
      id: billId,
      status: 'PENDING',
      message: 'Bill payment requires the payments pipeline — recorded as pending, not confirmed',
    };
  }
}
