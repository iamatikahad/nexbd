import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { BloodService } from './blood.service';
import {
  AddStaffDto,
  CreateBloodBankDto,
  CreateUnitDto,
  UnitActionDto,
} from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class BloodbanksService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
    private readonly blood: BloodService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  private async bankStaffRole(me: AuthUser, bankId: number): Promise<string | null> {
    const rows = await this.oracle.query<{ role: string }>(
      `SELECT role FROM blood_bank_staff
       WHERE bank_id = :b AND user_id = :u AND status = 'APPROVED'`,
      { b: bankId, u: me.id });
    return rows[0]?.role ?? null;
  }

  // ================= BLOOD BANKS =================

  async createBank(me: AuthUser, dto: CreateBloodBankDto) {
    const id = await this.oracle.transaction(async (conn) => {
      const newId = await this.blood.insertId(conn,
        `INSERT INTO blood_banks (id, name, hospital_id, org_id, address, district_id,
           upazila_id, phone, lat, lng, status, created_by, created_at)
         VALUES (blood_banks_seq.NEXTVAL, :n, :hid, :oid, :addr, :did, :uid2, :ph,
           :lat, :lng, 'PENDING', :u, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          n: dto.name, hid: dto.hospitalId ?? null, oid: dto.orgId ?? null,
          addr: dto.address ?? null, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          ph: dto.phone ?? null, lat: dto.lat ?? null, lng: dto.lng ?? null, u: me.id,
        });
      await conn.execute(
        `INSERT INTO blood_bank_staff (id, bank_id, user_id, role, status, approved_by, approved_at, created_at)
         VALUES (blood_bank_staff_seq.NEXTVAL, :b, :u, 'ADMIN', 'APPROVED', :u, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { b: newId, u: me.id });
      return newId;
    });
    await this.blood.audit(me.id, 'bank.create', 'blood_banks', id);
    return { id, status: 'PENDING' };
  }

  async myBanks(me: AuthUser) {
    const rows = await this.oracle.query<{ bankid: number }>(
      `SELECT bank_id AS bankId FROM blood_bank_staff WHERE user_id = :u AND status = 'APPROVED'`,
      { u: me.id });
    const ids = rows.map((r) => r.bankid);
    if (!ids.length) return [];
    const banks = await this.listBanks({});
    return banks.filter((b) => ids.includes((b as { id: number }).id));
  }

  async listBanks(q: { status?: string; districtId?: number } = {}) {
    return this.oracle.query(
      `SELECT b.id, b.name, b.hospital_id AS hospitalId, b.org_id AS orgId, b.address,
              b.district_id AS districtId, b.upazila_id AS upazilaId, b.phone, b.status,
              b.verified_at AS verifiedAt, dist.name_en AS districtName, up.name_en AS upazilaName,
              h.name AS hospitalName, o.name AS orgName,
              (SELECT COUNT(*) FROM blood_units u WHERE u.bank_id = b.id AND u.status = 'AVAILABLE' AND u.screening_status = 'PASSED') AS availableUnits
       FROM blood_banks b
       LEFT JOIN districts dist ON dist.id = b.district_id
       LEFT JOIN upazilas up ON up.id = b.upazila_id
       LEFT JOIN hospitals h ON h.id = b.hospital_id
       LEFT JOIN blood_organizations o ON o.id = b.org_id
       WHERE (:st IS NULL OR b.status = :st) AND (:did IS NULL OR b.district_id = :did)
       ORDER BY CASE WHEN b.status = 'VERIFIED' THEN 0 ELSE 1 END, b.name
       FETCH FIRST 100 ROWS ONLY`,
      { st: q.status ?? null, did: q.districtId ?? null });
  }

  async getBank(me: AuthUser, id: number) {
    const rows = await this.oracle.query(
      `SELECT b.*, dist.name_en AS districtName, up.name_en AS upazilaName,
              h.name AS hospitalName, o.name AS orgName
       FROM blood_banks b
       LEFT JOIN districts dist ON dist.id = b.district_id
       LEFT JOIN upazilas up ON up.id = b.upazila_id
       LEFT JOIN hospitals h ON h.id = b.hospital_id
       LEFT JOIN blood_organizations o ON o.id = b.org_id
       WHERE b.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Blood bank not found');
    const staff = await this.oracle.query(
      `SELECT s.id, s.user_id AS userId, s.role, s.status, u.display_name AS displayName
       FROM blood_bank_staff s JOIN users u ON u.id = s.user_id
       WHERE s.bank_id = :b`, { b: id });
    const [units] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_units WHERE bank_id = :b AND status = 'AVAILABLE' AND screening_status = 'PASSED'`,
      { b: id });
    const myRole = await this.bankStaffRole(me, id);
    return { ...(rows[0] as object), staff, myRole, availableUnits: Number(units?.c ?? 0) };
  }

  async moderateBank(me: AuthUser, id: number, action: 'verify' | 'reject' | 'suspend') {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const status = { verify: 'VERIFIED', reject: 'REJECTED', suspend: 'SUSPENDED' }[action];
    await this.oracle.execute(
      `UPDATE blood_banks SET status = :st, verified_by = :vb, verified_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { st: status, vb: action === 'verify' ? me.id : null, id });
    const bank = await this.oracle.query<{ createdby: number }>(
      `SELECT created_by AS createdBy FROM blood_banks WHERE id = :id`, { id });
    if (bank[0]) {
      await this.notifications.create(bank[0].createdby, 'BLOOD_BANK',
        `Blood bank ${status.toLowerCase()}`, `Blood bank #${id} was ${status.toLowerCase()}.`,
        `/blood/bloodbanks/${id}`);
    }
    await this.blood.audit(me.id, `bank.${action}`, 'blood_banks', id);
    return { id, status };
  }

  async addBankStaff(me: AuthUser, bankId: number, dto: AddStaffDto) {
    const role = await this.bankStaffRole(me, bankId);
    if (!this.isAdmin(me) && role !== 'ADMIN') throw new ForbiddenException('Bank admin only');
    await this.oracle.execute(
      `MERGE INTO blood_bank_staff s
       USING (SELECT :b AS bank_id, :u AS user_id FROM dual) x
       ON (s.bank_id = x.bank_id AND s.user_id = x.user_id)
       WHEN MATCHED THEN UPDATE SET status = 'APPROVED', role = :role
       WHEN NOT MATCHED THEN INSERT (id, bank_id, user_id, role, status, approved_by, approved_at, created_at)
            VALUES (blood_bank_staff_seq.NEXTVAL, :b, :u, :role, 'APPROVED', :approver, SYSTIMESTAMP, SYSTIMESTAMP)`,
      { b: bankId, u: dto.userId, role: dto.role ?? 'STAFF', approver: me.id });
    await this.blood.audit(me.id, 'bank.staff_add', 'blood_banks', bankId, `user=${dto.userId}`);
    return { ok: true };
  }

  async removeBankStaff(me: AuthUser, bankId: number, staffId: number) {
    const role = await this.bankStaffRole(me, bankId);
    if (!this.isAdmin(me) && role !== 'ADMIN') throw new ForbiddenException('Bank admin only');
    await this.oracle.execute(
      `DELETE FROM blood_bank_staff WHERE id = :s AND bank_id = :b`, { s: staffId, b: bankId });
    return { ok: true };
  }

  // ================= INVENTORY =================

  private async requireBankStaff(me: AuthUser, bankId: number) {
    const role = await this.bankStaffRole(me, bankId);
    const bank = await this.oracle.query<{ status: string }>(
      `SELECT status FROM blood_banks WHERE id = :id`, { id: bankId });
    if (!bank[0]) throw new NotFoundException('Blood bank not found');
    if (bank[0].status !== 'VERIFIED') throw new BadRequestException('Blood bank is not verified');
    if (!this.isAdmin(me) && !role) throw new ForbiddenException('Bank staff only');
    return role;
  }

  /** Receive stock — creates a unit in PENDING screening. */
  async receiveUnit(me: AuthUser, bankId: number, dto: CreateUnitDto) {
    await this.requireBankStaff(me, bankId);
    const id = await this.oracle.transaction(async (conn) => {
      const newId = await this.blood.insertId(conn,
        `INSERT INTO blood_units (id, bank_id, unit_code, blood_group, component, collected_at,
           expiry_at, screening_status, storage_location, status, created_at)
         VALUES (blood_units_seq.NEXTVAL, :b, :code, :bg, :comp, :col, :exp, 'PENDING', :loc, 'QUARANTINE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          b: bankId, code: dto.unitCode, bg: dto.bloodGroup, comp: dto.component ?? 'WHOLE_BLOOD',
          col: dto.collectedAt ? new Date(dto.collectedAt) : null,
          exp: dto.expiryAt ? new Date(dto.expiryAt) : null,
          loc: dto.storageLocation ?? null,
        });
      await conn.execute(
        `INSERT INTO blood_inventory_txns (id, bank_id, unit_id, txn_type, qty, notes, actor_id, created_at)
         VALUES (blood_inv_txns_seq.NEXTVAL, :b, :u, 'RECEIVE', 1, :notes, :a, SYSTIMESTAMP)`,
        { b: bankId, u: newId, notes: dto.notes ?? null, a: me.id });
      return newId;
    });
    await this.blood.audit(me.id, 'inventory.receive', 'blood_units', id, dto.unitCode);
    return { id, screeningStatus: 'PENDING', status: 'QUARANTINE' };
  }

  async listUnits(bankId: number, q: { status?: string; bloodGroup?: string; expiringWithinDays?: number } = {}) {
    const where = `WHERE u.bank_id = :b
      AND (:st IS NULL OR u.status = :st)
      AND (:bg IS NULL OR u.blood_group = :bg)
      ${q.expiringWithinDays ? 'AND u.expiry_at IS NOT NULL AND u.expiry_at <= TRUNC(SYSDATE) + :days AND u.status = \'AVAILABLE\'' : ''}`;
    return this.oracle.query(
      `SELECT u.id, u.unit_code AS unitCode, u.blood_group AS bloodGroup, u.component,
              u.collected_at AS collectedAt, u.expiry_at AS expiryAt,
              u.screening_status AS screeningStatus, u.storage_location AS storageLocation,
              u.status, u.created_at AS createdAt,
              (TRUNC(u.expiry_at) - TRUNC(SYSDATE)) AS daysToExpiry
       FROM blood_units u ${where}
       ORDER BY u.expiry_at ASC NULLS LAST, u.id DESC
       FETCH FIRST 200 ROWS ONLY`,
      { b: bankId, st: q.status ?? null, bg: q.bloodGroup ?? null, ...(q.expiringWithinDays ? { days: q.expiringWithinDays } : {}) });
  }

  /** Screening status change — only PASSED units may become AVAILABLE. */
  async screenUnit(me: AuthUser, unitId: number, dto: UnitActionDto) {
    const unit = await this.oracle.query<{ bankid: number; status: string }>(
      `SELECT bank_id AS bankId, status FROM blood_units WHERE id = :id`, { id: unitId });
    if (!unit[0]) throw new NotFoundException('Unit not found');
    const role = await this.requireBankStaff(me, unit[0].bankid);
    if (role !== 'ADMIN' && !this.isAdmin(me)) throw new ForbiddenException('Bank admin only');
    const screening = dto.screeningStatus;
    if (!screening) throw new BadRequestException('screeningStatus required');
    const newStatus = screening === 'PASSED' ? 'AVAILABLE' : screening === 'FAILED' ? 'RECALLED' : 'QUARANTINE';
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE blood_units SET screening_status = :sc, status = :st WHERE id = :id`,
        { sc: screening, st: newStatus, id: unitId });
      await conn.execute(
        `INSERT INTO blood_inventory_txns (id, bank_id, unit_id, txn_type, qty, notes, actor_id, created_at)
         VALUES (blood_inv_txns_seq.NEXTVAL, :b, :u, 'ADJUST', 1, :notes, :a, SYSTIMESTAMP)`,
        { b: unit[0].bankid, u: unitId, notes: `screening=${screening}`, a: me.id });
    });
    await this.blood.audit(me.id, 'inventory.screen', 'blood_units', unitId, screening);
    return { id: unitId, screeningStatus: screening, status: newStatus };
  }

  async unitAction(me: AuthUser, unitId: number, action: 'issue' | 'reserve' | 'release' | 'expire' | 'recall', notes?: string) {
    const unit = await this.oracle.query<{ bankid: number; status: string; screeningstatus: string; expiryat: Date | null }>(
      `SELECT bank_id AS bankId, status, screening_status AS screeningStatus, expiry_at AS expiryAt
       FROM blood_units WHERE id = :id`, { id: unitId });
    if (!unit[0]) throw new NotFoundException('Unit not found');
    const u = unit[0];
    const role = await this.requireBankStaff(me, u.bankid);
    if (role !== 'ADMIN' && !this.isAdmin(me)) throw new ForbiddenException('Bank admin only');

    const transitions: Record<string, { from: string[]; to: string; txn: string }> = {
      issue: { from: ['AVAILABLE', 'RESERVED'], to: 'ISSUED', txn: 'ISSUE' },
      reserve: { from: ['AVAILABLE'], to: 'RESERVED', txn: 'RESERVE' },
      release: { from: ['RESERVED'], to: 'AVAILABLE', txn: 'RELEASE' },
      expire: { from: ['AVAILABLE', 'RESERVED'], to: 'EXPIRED', txn: 'EXPIRE' },
      recall: { from: ['AVAILABLE', 'RESERVED', 'QUARANTINE'], to: 'RECALLED', txn: 'RECALL' },
    };
    const t = transitions[action];
    if (!t) throw new BadRequestException('Invalid action');
    if (!t.from.includes(u.status)) throw new BadRequestException(`Cannot ${action} a ${u.status} unit`);
    if (action === 'issue' && u.screeningstatus !== 'PASSED') {
      throw new BadRequestException('Unit must pass screening before issue');
    }
    if (action === 'expire' && u.expiryat && new Date(u.expiryat) > new Date()) {
      throw new BadRequestException('Unit has not reached expiry date');
    }

    await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `UPDATE blood_units SET status = :st WHERE id = :id AND status IN (${t.from.map((s) => `'${s}'`).join(',')})`,
        { st: t.to, id: unitId });
      if (!r.rowsAffected) throw new BadRequestException('Unit status changed concurrently — retry');
      await conn.execute(
        `INSERT INTO blood_inventory_txns (id, bank_id, unit_id, txn_type, qty, notes, actor_id, created_at)
         VALUES (blood_inv_txns_seq.NEXTVAL, :b, :u, :tt, 1, :notes, :a, SYSTIMESTAMP)`,
        { b: u.bankid, u: unitId, tt: t.txn, notes: notes ?? null, a: me.id });
    });
    await this.blood.audit(me.id, `inventory.${action}`, 'blood_units', unitId, notes);
    return { id: unitId, status: t.to };
  }

  async inventoryTxns(bankId: number) {
    return this.oracle.query(
      `SELECT t.id, t.unit_id AS unitId, t.txn_type AS txnType, t.qty, t.notes,
              t.actor_id AS actorId, t.created_at AS createdAt,
              u.unit_code AS unitCode, u.blood_group AS bloodGroup,
              u2.display_name AS actorName
       FROM blood_inventory_txns t
       LEFT JOIN blood_units u ON u.id = t.unit_id
       LEFT JOIN users u2 ON u2.id = t.actor_id
       WHERE t.bank_id = :b ORDER BY t.id DESC FETCH FIRST 200 ROWS ONLY`,
      { b: bankId });
  }

  async stockReport(bankId: number) {
    return this.oracle.query(
      `SELECT blood_group AS bloodGroup, component, status,
              COUNT(*) AS units,
              MIN(expiry_at) AS earliestExpiry, MAX(expiry_at) AS latestExpiry
       FROM blood_units WHERE bank_id = :b
       GROUP BY blood_group, component, status ORDER BY blood_group, status`,
      { b: bankId });
  }

  /** Near-expiry units across verified banks (admin + bank staff see own). */
  async expiring(me: AuthUser, days = 7) {
    let where = `u.status = 'AVAILABLE' AND u.expiry_at IS NOT NULL
      AND u.expiry_at <= TRUNC(SYSDATE) + :days AND u.expiry_at >= TRUNC(SYSDATE)`;
    const binds: Record<string, unknown> = { days };
    if (!this.isAdmin(me)) {
      const banks = await this.oracle.query<{ id: number }>(
        `SELECT bank_id AS id FROM blood_bank_staff WHERE user_id = :u AND status = 'APPROVED'`,
        { u: me.id });
      const ids = banks.map((b) => b.id);
      if (!ids.length) return [];
      where += ` AND u.bank_id IN (${ids.join(',')})`;
    }
    return this.oracle.query(
      `SELECT u.id, u.bank_id AS bankId, b.name AS bankName, u.unit_code AS unitCode,
              u.blood_group AS bloodGroup, u.component, u.expiry_at AS expiryAt,
              (TRUNC(u.expiry_at) - TRUNC(SYSDATE)) AS daysToExpiry
       FROM blood_units u JOIN blood_banks b ON b.id = u.bank_id
       WHERE ${where} ORDER BY u.expiry_at FETCH FIRST 100 ROWS ONLY`, binds);
  }
}
