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
import { CreateCampDto, CreateOrgDto, UpdateCampDto, UpdateOrgDto } from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class OrgsService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
    private readonly blood: BloodService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  // ================= ORGANIZATIONS =================

  async createOrg(me: AuthUser, dto: CreateOrgDto) {
    const id = await this.oracle.transaction(async (conn) => {
      const newId = await this.blood.insertId(conn,
        `INSERT INTO blood_organizations (id, name, description, logo_media_id, cover_media_id,
           phone, email, address, division, district_id, upazila_id, contact_person, website,
           status, created_by, created_at)
         VALUES (blood_orgs_seq.NEXTVAL, :n, :descr, :logo, :cover, :ph, :em, :addr, :div,
           :did, :uid2, :cp, :web, 'PENDING', :u, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          n: dto.name, descr: dto.description ?? null, logo: dto.logoMediaId ?? null,
          cover: dto.coverMediaId ?? null, ph: dto.phone ?? null, em: dto.email ?? null,
          addr: dto.address ?? null, div: dto.division ?? null, did: dto.districtId ?? null,
          uid2: dto.upazilaId ?? null, cp: dto.contactPerson ?? null, web: dto.website ?? null,
          u: me.id,
        });
      await conn.execute(
        `INSERT INTO blood_org_members (id, org_id, user_id, role, status, approved_by, approved_at, joined_at)
         VALUES (blood_org_members_seq.NEXTVAL, :o, :u, 'ADMIN', 'APPROVED', :u, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { o: newId, u: me.id });
      return newId;
    });
    await this.blood.audit(me.id, 'org.create', 'blood_organizations', id);
    return { id, status: 'PENDING' };
  }

  async listOrgs(q: { status?: string; districtId?: number; page?: number; limit?: number } = {}) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(50, q.limit ?? 20);
    const offset = (page - 1) * limit;
    const where = `WHERE (:st IS NULL OR o.status = :st) AND (:did IS NULL OR o.district_id = :did)`;
    const binds = { st: q.status ?? null, did: q.districtId ?? null, off: offset, lim: limit };
    const rows = await this.oracle.query(
      `SELECT o.id, o.name, o.description, o.phone, o.email, o.address, o.division,
              o.district_id AS districtId, o.upazila_id AS upazilaId, o.contact_person AS contactPerson,
              o.website, o.status, o.logo_media_id AS logoMediaId, o.cover_media_id AS coverMediaId,
              o.verified_at AS verifiedAt, o.created_at AS createdAt,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              (SELECT COUNT(*) FROM blood_org_members m WHERE m.org_id = o.id AND m.status = 'APPROVED') AS memberCount,
              (SELECT COUNT(*) FROM blood_camps c WHERE c.org_id = o.id AND c.status IN ('APPROVED','PUBLISHED')) AS campCount
       FROM blood_organizations o
       LEFT JOIN districts dist ON dist.id = o.district_id
       LEFT JOIN upazilas up ON up.id = o.upazila_id
       ${where} ORDER BY CASE WHEN o.status = 'VERIFIED' THEN 0 ELSE 1 END, o.name
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`, binds);
    const countBinds = { st: q.status ?? null, did: q.districtId ?? null };
    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_organizations o ${where}`, countBinds);
    return { items: rows, page, limit, total: Number(total?.c ?? 0) };
  }

  async getOrg(me: AuthUser, id: number) {
    const rows = await this.oracle.query(
      `SELECT o.*, dist.name_en AS districtName, up.name_en AS upazilaName,
              u.display_name AS creatorName
       FROM blood_organizations o
       LEFT JOIN districts dist ON dist.id = o.district_id
       LEFT JOIN upazilas up ON up.id = o.upazila_id
       JOIN users u ON u.id = o.created_by
       WHERE o.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Organization not found');
    const members = await this.oracle.query(
      `SELECT m.id, m.user_id AS userId, m.role, m.status, m.joined_at AS joinedAt,
              m.approved_at AS approvedAt, u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM blood_org_members m JOIN users u ON u.id = m.user_id
       WHERE m.org_id = :o ORDER BY CASE WHEN m.role = 'ADMIN' THEN 0 ELSE 1 END, m.joined_at`, { o: id });
    const camps = await this.oracle.query(
      `SELECT id, title, camp_date AS campDate, venue, status, capacity,
              (SELECT COUNT(*) FROM blood_camp_registrations cr WHERE cr.camp_id = blood_camps.id AND cr.status != 'CANCELLED') AS registered
       FROM blood_camps WHERE org_id = :o ORDER BY camp_date DESC FETCH FIRST 20 ROWS ONLY`, { o: id });
    const myMembership = await this.oracle.query<{ role: string; status: string }>(
      `SELECT role, status FROM blood_org_members WHERE org_id = :o AND user_id = :u`,
      { o: id, u: me.id });
    return { ...(rows[0] as object), members, camps, myMembership: myMembership[0] ?? null };
  }

  async updateOrg(me: AuthUser, id: number, dto: UpdateOrgDto) {
    await this.requireOrgAdmin(me, id);
    await this.oracle.execute(
      `UPDATE blood_organizations SET
         name = NVL(:n, name), description = NVL(:descr, description),
         logo_media_id = NVL(:logo, logo_media_id), cover_media_id = NVL(:cover, cover_media_id),
         phone = NVL(:ph, phone), email = NVL(:em, email), address = NVL(:addr, address),
         division = NVL(:div, division), district_id = NVL(:did, district_id),
         upazila_id = NVL(:uid2, upazila_id), contact_person = NVL(:cp, contact_person),
         website = NVL(:web, website), updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        n: dto.name ?? null, descr: dto.description ?? null, logo: dto.logoMediaId ?? null,
        cover: dto.coverMediaId ?? null, ph: dto.phone ?? null, em: dto.email ?? null,
        addr: dto.address ?? null, div: dto.division ?? null, did: dto.districtId ?? null,
        uid2: dto.upazilaId ?? null, cp: dto.contactPerson ?? null, web: dto.website ?? null,
        id,
      });
    await this.blood.audit(me.id, 'org.update', 'blood_organizations', id);
    return this.getOrg(me, id);
  }

  async moderateOrg(me: AuthUser, id: number, action: 'verify' | 'reject' | 'suspend' | 'restore') {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const status = { verify: 'VERIFIED', reject: 'REJECTED', suspend: 'SUSPENDED', restore: 'PENDING' }[action];
    await this.oracle.execute(
      `UPDATE blood_organizations SET status = :st,
         verified_by = CASE WHEN :act = 'verify' THEN :u ELSE verified_by END,
         verified_at = CASE WHEN :act = 'verify' THEN SYSTIMESTAMP ELSE verified_at END,
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { st: status, act: action, u: me.id, id });
    // notify creator
    const org = await this.oracle.query<{ createdby: number }>(
      `SELECT created_by AS createdBy FROM blood_organizations WHERE id = :id`, { id });
    if (org[0]) {
      await this.notifications.create(org[0].createdby, 'BLOOD_ORG',
        `Organization ${status.toLowerCase()}`,
        `Your organization "#${id}" was ${status.toLowerCase()}.`, `/blood/organizations/${id}`);
    }
    await this.blood.audit(me.id, `org.${action}`, 'blood_organizations', id);
    return { id, status };
  }

  async joinOrg(me: AuthUser, id: number) {
    const org = await this.oracle.query<{ status: string }>(
      `SELECT status FROM blood_organizations WHERE id = :id`, { id });
    if (!org[0]) throw new NotFoundException('Organization not found');
    if (org[0].status !== 'VERIFIED') throw new BadRequestException('Organization is not verified');
    await this.oracle.execute(
      `MERGE INTO blood_org_members m
       USING (SELECT :o AS org_id, :u AS user_id FROM dual) s
       ON (m.org_id = s.org_id AND m.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET status = 'PENDING'
       WHEN NOT MATCHED THEN INSERT (id, org_id, user_id, role, status, joined_at)
            VALUES (blood_org_members_seq.NEXTVAL, :o, :u, 'MEMBER', 'PENDING', SYSTIMESTAMP)`,
      { o: id, u: me.id });
    return { status: 'PENDING' };
  }

  async moderateMember(me: AuthUser, orgId: number, memberId: number, action: 'approve' | 'reject' | 'remove') {
    await this.requireOrgAdmin(me, orgId);
    if (action === 'remove') {
      await this.oracle.execute(
        `DELETE FROM blood_org_members WHERE id = :m AND org_id = :o`, { m: memberId, o: orgId });
    } else {
      const status = action === 'approve' ? 'APPROVED' : 'REJECTED';
      await this.oracle.execute(
        `UPDATE blood_org_members SET status = :st,
           approved_by = CASE WHEN :st = 'APPROVED' THEN :u ELSE approved_by END,
           approved_at = CASE WHEN :st = 'APPROVED' THEN SYSTIMESTAMP ELSE approved_at END
         WHERE id = :m AND org_id = :o`,
        { st: status, u: me.id, m: memberId, o: orgId });
      const m = await this.oracle.query<{ userid: number }>(
        `SELECT user_id AS userId FROM blood_org_members WHERE id = :m`, { m: memberId });
      if (m[0]) {
        await this.notifications.create(m[0].userid, 'BLOOD_ORG',
          `Organization membership ${status.toLowerCase()}`,
          `Your join request for organization #${orgId} was ${status.toLowerCase()}.`,
          `/blood/organizations/${orgId}`);
      }
    }
    await this.blood.audit(me.id, `org.member_${action}`, 'blood_org_members', memberId);
    return { ok: true };
  }

  private async requireOrgAdmin(me: AuthUser, orgId: number) {
    if (this.isAdmin(me)) return;
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_org_members
       WHERE org_id = :o AND user_id = :u AND role = 'ADMIN' AND status = 'APPROVED'`,
      { o: orgId, u: me.id });
    if (!Number(rows[0]?.c)) throw new ForbiddenException('Organization admin only');
  }

  async myOrgs(me: AuthUser) {
    return this.oracle.query(
      `SELECT o.id, o.name, o.status, o.district_id AS districtId, m.role, m.status AS memberStatus,
              dist.name_en AS districtName
       FROM blood_org_members m JOIN blood_organizations o ON o.id = m.org_id
       LEFT JOIN districts dist ON dist.id = o.district_id
       WHERE m.user_id = :u ORDER BY m.joined_at DESC`, { u: me.id });
  }

  // ================= CAMPS =================

  async createCamp(me: AuthUser, dto: CreateCampDto) {
    // org admin or platform admin only (or individual verified org member)
    if (dto.orgId) await this.requireOrgAdmin(me, dto.orgId);
    else if (!this.isAdmin(me)) {
      // allow any verified org member to create under their org — require orgId then
      throw new BadRequestException('Camps must be created under a verified organization');
    }
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO blood_camps (id, org_id, title, description, camp_date, start_time, end_time,
         venue, address, district_id, upazila_id, lat, lng, contact_name, contact_phone,
         capacity, status, created_by, created_at)
       VALUES (blood_camps_seq.NEXTVAL, :org, :t, :descr, :cdate, :st, :et, :venue, :addr,
         :did, :uid2, :lat, :lng, :cn, :cph, :cap, 'PENDING', :u, SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        org: dto.orgId ?? null, t: dto.title, descr: dto.description ?? null,
        cdate: new Date(dto.campDate), st: dto.startTime ?? null, et: dto.endTime ?? null,
        venue: dto.venue ?? null, addr: dto.address ?? null, did: dto.districtId ?? null,
        uid2: dto.upazilaId ?? null, lat: dto.lat ?? null, lng: dto.lng ?? null,
        cn: dto.contactName ?? null, cph: dto.contactPhone ?? null, cap: dto.capacity ?? null, u: me.id,
      }));
    await this.blood.audit(me.id, 'camp.create', 'blood_camps', id);
    return { id, status: 'PENDING' };
  }

  async listCamps(q: { status?: string; districtId?: number; upcoming?: boolean; page?: number; limit?: number } = {}) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(50, q.limit ?? 20);
    const offset = (page - 1) * limit;
    const where = `WHERE (:st IS NULL OR c.status = :st) AND (:did IS NULL OR c.district_id = :did)
      ${q.upcoming ? "AND c.camp_date >= TRUNC(SYSDATE) AND c.status IN ('APPROVED','PUBLISHED')" : ''}`;
    const binds = { st: q.status ?? null, did: q.districtId ?? null, off: offset, lim: limit };
    const rows = await this.oracle.query(
      `SELECT c.id, c.org_id AS orgId, c.title, c.description, c.camp_date AS campDate,
              c.start_time AS startTime, c.end_time AS endTime, c.venue, c.address,
              c.district_id AS districtId, c.upazila_id AS upazilaId, c.contact_name AS contactName,
              c.contact_phone AS contactPhone, c.capacity, c.status, c.created_at AS createdAt,
              o.name AS orgName, dist.name_en AS districtName, up.name_en AS upazilaName,
              (SELECT COUNT(*) FROM blood_camp_registrations cr WHERE cr.camp_id = c.id AND cr.status != 'CANCELLED') AS registered
       FROM blood_camps c
       LEFT JOIN blood_organizations o ON o.id = c.org_id
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN upazilas up ON up.id = c.upazila_id
       ${where} ORDER BY c.camp_date DESC NULLS LAST
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`, binds);
    const countBinds = { st: q.status ?? null, did: q.districtId ?? null };
    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_camps c ${where}`, countBinds);
    return { items: rows, page, limit, total: Number(total?.c ?? 0) };
  }

  async getCamp(me: AuthUser, id: number) {
    const rows = await this.oracle.query(
      `SELECT c.id, c.org_id AS orgId, c.title, c.description, c.camp_date AS campDate,
              c.start_time AS startTime, c.end_time AS endTime, c.venue, c.address,
              c.district_id AS districtId, c.upazila_id AS upazilaId,
              c.contact_name AS contactName, c.contact_phone AS contactPhone,
              c.capacity, c.status, c.created_at AS createdAt,
              o.name AS orgName, dist.name_en AS districtName, up.name_en AS upazilaName
       FROM blood_camps c
       LEFT JOIN blood_organizations o ON o.id = c.org_id
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN upazilas up ON up.id = c.upazila_id
       WHERE c.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Camp not found');
    const regs = await this.oracle.query(
      `SELECT cr.id, cr.user_id AS userId, cr.status, cr.registered_at AS registeredAt,
              cr.checked_in_at AS checkedInAt, u.display_name AS displayName
       FROM blood_camp_registrations cr JOIN users u ON u.id = cr.user_id
       WHERE cr.camp_id = :c ORDER BY cr.registered_at`, { c: id });
    const myReg = await this.oracle.query(
      `SELECT id, status FROM blood_camp_registrations WHERE camp_id = :c AND user_id = :u`,
      { c: id, u: me.id });
    return { ...(rows[0] as object), registrations: regs, myRegistration: myReg[0] ?? null };
  }

  async updateCamp(me: AuthUser, id: number, dto: UpdateCampDto) {
    const camp = await this.getCamp(me, id);
    const c = camp as Record<string, unknown>;
    if (c.orgid) await this.requireOrgAdmin(me, Number(c.orgid));
    else if (!this.isAdmin(me)) throw new ForbiddenException('Not authorized');
    if (!['DRAFT', 'PENDING', 'REJECTED'].includes(String(c.status))) {
      throw new BadRequestException('Cannot edit a published camp');
    }
    await this.oracle.execute(
      `UPDATE blood_camps SET
         title = NVL(:t, title), description = NVL(:descr, description),
         camp_date = NVL(:cdate, camp_date), start_time = NVL(:st, start_time),
         end_time = NVL(:et, end_time), venue = NVL(:venue, venue), address = NVL(:addr, address),
         district_id = NVL(:did, district_id), upazila_id = NVL(:uid2, upazila_id),
         lat = NVL(:lat, lat), lng = NVL(:lng, lng), contact_name = NVL(:cn, contact_name),
         contact_phone = NVL(:cph, contact_phone), capacity = NVL(:cap, capacity),
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        t: dto.title ?? null, descr: dto.description ?? null,
        cdate: dto.campDate ? new Date(dto.campDate) : null, st: dto.startTime ?? null,
        et: dto.endTime ?? null, venue: dto.venue ?? null, addr: dto.address ?? null,
        did: dto.districtId ?? null, uid2: dto.upazilaId ?? null, lat: dto.lat ?? null,
        lng: dto.lng ?? null, cn: dto.contactName ?? null, cph: dto.contactPhone ?? null,
        cap: dto.capacity ?? null, id,
      });
    await this.blood.audit(me.id, 'camp.update', 'blood_camps', id);
    return this.getCamp(me, id);
  }

  async campAction(me: AuthUser, id: number, action: 'submit' | 'approve' | 'reject' | 'publish' | 'cancel' | 'complete') {
    const camp = await this.getCamp(me, id);
    const c = camp as Record<string, unknown>;
    const orgAdmin = c.orgid ? await this.isOrgAdmin(me, Number(c.orgid)) : false;
    if (!this.isAdmin(me) && !orgAdmin) throw new ForbiddenException('Not authorized');

    const transitions: Record<string, { from: string[]; to: string }> = {
      submit: { from: ['DRAFT', 'REJECTED'], to: 'PENDING' },
      approve: { from: ['PENDING'], to: 'APPROVED' },
      reject: { from: ['PENDING', 'APPROVED'], to: 'REJECTED' },
      publish: { from: ['APPROVED'], to: 'PUBLISHED' },
      cancel: { from: ['DRAFT', 'PENDING', 'APPROVED', 'PUBLISHED'], to: 'CANCELLED' },
      complete: { from: ['PUBLISHED', 'APPROVED'], to: 'COMPLETED' },
    };
    const t = transitions[action];
    if (!t) throw new BadRequestException('Invalid action');
    if (!t.from.includes(String(c.status))) {
      throw new BadRequestException(`Cannot ${action} a ${c.status} camp`);
    }
    await this.oracle.execute(
      `UPDATE blood_camps SET status = :st, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { st: t.to, id });
    await this.blood.audit(me.id, `camp.${action}`, 'blood_camps', id);
    return this.getCamp(me, id);
  }

  async registerCamp(me: AuthUser, id: number) {
    const camp = await this.getCamp(me, id);
    const c = camp as Record<string, unknown>;
    if (!['APPROVED', 'PUBLISHED'].includes(String(c.status))) {
      throw new BadRequestException('Camp is not open for registration');
    }
    const cap = c.capacity ? Number(c.capacity) : null;
    const regs = camp.registrations as unknown[];
    if (cap && regs.length >= cap) throw new BadRequestException('Camp is full');
    await this.oracle.execute(
      `MERGE INTO blood_camp_registrations r
       USING (SELECT :c AS camp_id, :u AS user_id FROM dual) s
       ON (r.camp_id = s.camp_id AND r.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET status = 'REGISTERED'
       WHEN NOT MATCHED THEN INSERT (id, camp_id, user_id, status, registered_at)
            VALUES (blood_camp_regs_seq.NEXTVAL, :c, :u, 'REGISTERED', SYSTIMESTAMP)`,
      { c: id, u: me.id });
    return { status: 'REGISTERED' };
  }

  async checkInCamp(me: AuthUser, id: number, registrationId: number) {
    const camp = await this.getCamp(me, id);
    const c = camp as Record<string, unknown>;
    const orgAdmin = c.orgid ? await this.isOrgAdmin(me, Number(c.orgid)) : false;
    if (!this.isAdmin(me) && !orgAdmin) throw new ForbiddenException('Not authorized');
    await this.oracle.execute(
      `UPDATE blood_camp_registrations SET status = 'CHECKED_IN', checked_in_at = SYSTIMESTAMP
       WHERE id = :r AND camp_id = :c AND status = 'REGISTERED'`,
      { r: registrationId, c: id });
    return { ok: true };
  }

  async cancelRegistration(me: AuthUser, id: number) {
    await this.oracle.execute(
      `UPDATE blood_camp_registrations SET status = 'CANCELLED'
       WHERE camp_id = :c AND user_id = :u AND status = 'REGISTERED'`,
      { c: id, u: me.id });
    return { ok: true };
  }

  private async isOrgAdmin(me: AuthUser, orgId: number) {
    if (this.isAdmin(me)) return true;
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_org_members
       WHERE org_id = :o AND user_id = :u AND role = 'ADMIN' AND status = 'APPROVED'`,
      { o: orgId, u: me.id });
    return Number(rows[0]?.c) > 0;
  }
}
