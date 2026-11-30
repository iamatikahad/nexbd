import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { RewardsService } from '../rewards/rewards.service';
import { BloodService, compatibleDonorsFor } from './blood.service';
import {
  AssignDonorDto,
  CreateDonationDto,
  CreateRequestDto,
  RespondDto,
  UpdateRequestDto,
  VerifyRejectDto,
} from './blood.dto';

const OPEN_STATUSES = ['PENDING', 'PENDING_VERIFICATION', 'APPROVED', 'SEARCHING', 'DONOR_FOUND', 'DONOR_ACCEPTED', 'DONATION_ARRANGED'];
const EDITABLE = ['PENDING', 'PENDING_VERIFICATION', 'APPROVED', 'DRAFT'];
const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

type BloodRequestRow = Record<string, unknown> & {
  id: number;
  requesterid: number;
  status: string;
  hospitalid: number | null;
};

@Injectable()
export class RequestsService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
    private readonly blood: BloodService,
    private readonly rewards: RewardsService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  private async myDonorId(me: AuthUser): Promise<number | null> {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM blood_donors WHERE user_id = :u AND deactivated_at IS NULL`, { u: me.id });
    return rows[0]?.id ?? null;
  }

  private async getRequest(id: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, requester_id AS requesterId, patient_name AS patientName,
              blood_group AS bloodGroup, units_needed AS unitsNeeded, component,
              request_type AS requestType, hospital_id AS hospitalId,
              hospital_name AS hospitalName, hospital_address AS hospitalAddress,
              division, district_id AS districtId, upazila_id AS upazilaId,
              lat, lng, required_date AS requiredDate, required_time AS requiredTime,
              contact_person AS contactPerson, contact_phone AS contactPhone,
              priority, notes, requester_relation AS requesterRelation,
              status, is_emergency AS isEmergency, verified_at AS verifiedAt,
              verified_by AS verifiedBy, alert_sent_at AS alertSentAt,
              created_at AS createdAt, updated_at AS updatedAt
       FROM blood_requests WHERE id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Blood request not found');
    return rows[0] as BloodRequestRow;
  }

  private async canManage(me: AuthUser, req: { requesterid: number; hospitalid: number | null }) {
    if (this.isAdmin(me) || req.requesterid === me.id) return true;
    if (req.hospitalid) {
      const staff = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM blood_hospital_staff
         WHERE hospital_id = :h AND user_id = :u AND status = 'APPROVED'`,
        { h: req.hospitalid, u: me.id });
      if (Number(staff[0]?.c)) return true;
    }
    return false;
  }

  private requestSelect(extra = '') {
    return `SELECT r.id, r.requester_id AS requesterId, r.patient_name AS patientName,
       r.blood_group AS bloodGroup, r.units_needed AS unitsNeeded, r.component,
       r.request_type AS requestType, r.hospital_id AS hospitalId,
       r.hospital_name AS hospitalName, r.hospital_address AS hospitalAddress,
       r.division, r.district_id AS districtId, r.upazila_id AS upazilaId,
       r.lat, r.lng, r.required_date AS requiredDate, r.required_time AS requiredTime,
       r.contact_person AS contactPerson, r.contact_phone AS contactPhone,
       r.priority, r.notes, r.requester_relation AS requesterRelation,
       r.status, r.is_emergency AS isEmergency, r.alert_sent_at AS alertSentAt,
       r.created_at AS createdAt, r.updated_at AS updatedAt,
       dist.name_en AS districtName, up.name_en AS upazilaName,
       u.display_name AS requesterName, u.avatar_url AS requesterAvatar,
       h.name AS hospitalRecordName ${extra}
     FROM blood_requests r
     JOIN users u ON u.id = r.requester_id
     LEFT JOIN districts dist ON dist.id = r.district_id
     LEFT JOIN upazilas up ON up.id = r.upazila_id
     LEFT JOIN hospitals h ON h.id = r.hospital_id`;
  }

  async create(me: AuthUser, dto: CreateRequestDto) {
    // duplicate-request guard: same requester + group + open status within 24h
    const dup = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_requests
       WHERE requester_id = :u AND blood_group = :bg
         AND status IN (${OPEN_STATUSES.map((s) => `'${s}'`).join(',')})
         AND created_at > SYSTIMESTAMP - INTERVAL '24' HOUR`,
      { u: me.id, bg: dto.bloodGroup });
    if (Number(dup[0]?.c) > 0) {
      throw new BadRequestException('You already have an open request for this blood group. Please update or cancel it first.');
    }
    // suspicious-request heuristic: emergency flag requires contact phone
    if (dto.isEmergency && !dto.contactPhone && !dto.contactPerson) {
      throw new BadRequestException('Emergency requests require a contact person and phone number.');
    }
    const isEmergency = !!dto.isEmergency || dto.priority === 'EMERGENCY' || dto.requestType === 'EMERGENCY';
    const status = isEmergency ? 'SEARCHING' : 'PENDING';
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO blood_requests (id, requester_id, patient_name, blood_group, units_needed,
         component, request_type, hospital_id, hospital_name, hospital_address, division,
         district_id, upazila_id, lat, lng, required_date, required_time, contact_person,
         contact_phone, priority, notes, requester_relation, status, is_emergency, created_at)
       VALUES (blood_requests_seq.NEXTVAL, :u, :pn, :bg, :units, :comp, :rtype, :hid,
         :hn, :ha, :div, :did, :uid2, :lat, :lng, :rdate, :rtime, :cp, :cph, :prio,
         :notes, :rel, :status, :emerg, SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        u: me.id, pn: dto.patientName, bg: dto.bloodGroup, units: dto.unitsNeeded ?? 1,
        comp: dto.component ?? 'WHOLE_BLOOD', rtype: dto.requestType ?? (isEmergency ? 'EMERGENCY' : 'NORMAL'),
        hid: dto.hospitalId ?? null, hn: dto.hospitalName ?? null, ha: dto.hospitalAddress ?? null,
        div: dto.division ?? null, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
        lat: dto.lat ?? null, lng: dto.lng ?? null,
        rdate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        rtime: dto.requiredTime ?? null, cp: dto.contactPerson ?? null, cph: dto.contactPhone ?? null,
        prio: dto.priority ?? (isEmergency ? 'EMERGENCY' : 'NORMAL'), notes: dto.notes ?? null,
        rel: dto.requesterRelation ?? null, status, emerg: isEmergency ? 1 : 0,
      }));
    await this.blood.audit(me.id, 'request.create', 'blood_requests', id, dto.bloodGroup);

    if (isEmergency) await this.fanOutEmergency(id);
    else await this.notifications.create(me.id, 'BLOOD_REQUEST', 'Blood request submitted',
      `Request #${id} for ${dto.bloodGroup} is pending review.`, `/blood/requests/${id}`);
    return this.get(me, id);
  }

  async get(me: AuthUser, id: number) {
    const req = await this.getRequest(id);
    const donorId = await this.myDonorId(me);
    if (!(await this.canManage(me, req))) {
      // donors may view requests they responded to
      if (donorId) {
        const rd = await this.oracle.query<{ c: number }>(
          `SELECT COUNT(*) AS c FROM blood_request_donors WHERE request_id = :r AND donor_id = :d`,
          { r: id, d: donorId });
        if (!Number(rd[0]?.c)) throw new ForbiddenException('Not authorized');
      } else {
        throw new ForbiddenException('Not authorized');
      }
    }
    const rows = await this.oracle.query(
      `${this.requestSelect()} WHERE r.id = :id`, { id });
    const responses = await this.oracle.query(
      `SELECT rd.id, rd.donor_id AS donorId, rd.response, rd.message, rd.responded_at AS respondedAt,
              rd.created_at AS createdAt, d.blood_group AS bloodGroup, d.availability, d.status AS donorStatus,
              u.display_name AS donorName, u.avatar_url AS donorAvatar,
              dist.name_en AS donorDistrict,
              CASE WHEN rd.donor_id = :md THEN 1 ELSE 0 END AS isMine
       FROM blood_request_donors rd
       JOIN blood_donors d ON d.id = rd.donor_id
       JOIN users u ON u.id = d.user_id
       LEFT JOIN districts dist ON dist.id = d.district_id
       WHERE rd.request_id = :r ORDER BY rd.responded_at DESC NULLS LAST, rd.id DESC`,
      { r: id, md: donorId ?? -1 });
    return { ...(rows[0] as object), responses };
  }

  async list(me: AuthUser, opts: { status?: string; scope?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(50, opts.limit ?? 20);
    const offset = (page - 1) * limit;
    let where = '1=1';
    const binds: Record<string, unknown> = { off: offset, lim: limit };
    if (opts.status) { where += ' AND r.status = :st'; binds.st = opts.status; }

    if (opts.scope === 'mine') {
      where += ' AND r.requester_id = :u'; binds.u = me.id;
    } else if (opts.scope === 'hospital') {
      const staff = await this.oracle.query<{ hospitalid: number }>(
        `SELECT hospital_id AS hospitalId FROM blood_hospital_staff
         WHERE user_id = :u AND status = 'APPROVED'`, { u: me.id });
      const ids = staff.map((s) => s.hospitalid);
      if (!ids.length) return { items: [], page, limit, total: 0 };
      where += ` AND r.hospital_id IN (${ids.join(',')})`;
    } else if (opts.scope === 'org') {
      const orgs = await this.oracle.query<{ orgid: number }>(
        `SELECT org_id AS orgId FROM blood_org_members WHERE user_id = :u AND status = 'APPROVED' AND role = 'ADMIN'`,
        { u: me.id });
      const ids = orgs.map((o) => o.orgid);
      if (!ids.length) return { items: [], page, limit, total: 0 };
      where += ` AND EXISTS (SELECT 1 FROM blood_donors d WHERE d.org_id IN (${ids.join(',')}))`;
      // org scope shows requests in org districts — simpler: requests created by org members
      where = `r.requester_id IN (SELECT user_id FROM blood_org_members WHERE org_id IN (${ids.join(',')}) AND status='APPROVED')` + (opts.status ? ' AND r.status = :st' : '');
      if (opts.status) binds.st = opts.status;
    } else if (!this.isAdmin(me)) {
      // regular users see own requests + open requests they can respond to
      const donorId = await this.myDonorId(me);
      where += donorId
        ? ` AND (r.requester_id = :u OR EXISTS (SELECT 1 FROM blood_request_donors rd WHERE rd.request_id = r.id AND rd.donor_id = :d))`
        : ' AND r.requester_id = :u';
      binds.u = me.id;
      if (donorId) binds.d = donorId;
      if (!opts.status) where += ` AND r.status IN (${OPEN_STATUSES.map((s) => `'${s}'`).join(',')})`;
    }

    const rows = await this.oracle.query(
      `${this.requestSelect()} WHERE ${where} ORDER BY r.is_emergency DESC, r.id DESC
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`,
      binds);
    const countBinds = { ...binds };
    delete countBinds.off;
    delete countBinds.lim;
    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_requests r WHERE ${where}`, countBinds);
    return { items: rows, page, limit, total: Number(total?.c ?? 0) };
  }

  async update(me: AuthUser, id: number, dto: UpdateRequestDto) {
    const req = await this.getRequest(id);
    if (!(await this.canManage(me, req))) throw new ForbiddenException('Not authorized');
    if (!EDITABLE.includes(req.status)) throw new BadRequestException(`Cannot edit a ${req.status} request`);
    await this.oracle.execute(
      `UPDATE blood_requests SET
         patient_name = NVL(:pn, patient_name), blood_group = NVL(:bg, blood_group),
         units_needed = NVL(:units, units_needed), component = NVL(:comp, component),
         request_type = NVL(:rtype, request_type), hospital_id = NVL(:hid, hospital_id),
         hospital_name = NVL(:hn, hospital_name), hospital_address = NVL(:ha, hospital_address),
         division = NVL(:div, division), district_id = NVL(:did, district_id),
         upazila_id = NVL(:uid2, upazila_id), lat = NVL(:lat, lat), lng = NVL(:lng, lng),
         required_date = NVL(:rdate, required_date), required_time = NVL(:rtime, required_time),
         contact_person = NVL(:cp, contact_person), contact_phone = NVL(:cph, contact_phone),
         priority = NVL(:prio, priority), notes = NVL(:notes, notes),
         requester_relation = NVL(:rel, requester_relation), updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        pn: dto.patientName ?? null, bg: dto.bloodGroup ?? null, units: dto.unitsNeeded ?? null,
        comp: dto.component ?? null, rtype: dto.requestType ?? null, hid: dto.hospitalId ?? null,
        hn: dto.hospitalName ?? null, ha: dto.hospitalAddress ?? null, div: dto.division ?? null,
        did: dto.districtId ?? null, uid2: dto.upazilaId ?? null, lat: dto.lat ?? null,
        lng: dto.lng ?? null, rdate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        rtime: dto.requiredTime ?? null, cp: dto.contactPerson ?? null, cph: dto.contactPhone ?? null,
        prio: dto.priority ?? null, notes: dto.notes ?? null, rel: dto.requesterRelation ?? null,
        id,
      });
    await this.blood.audit(me.id, 'request.update', 'blood_requests', id);
    return this.get(me, id);
  }

  async cancel(me: AuthUser, id: number) {
    const req = await this.getRequest(id);
    if (!(await this.canManage(me, req))) throw new ForbiddenException('Not authorized');
    if (['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(req.status)) {
      throw new BadRequestException(`Request already ${req.status.toLowerCase()}`);
    }
    await this.oracle.execute(
      `UPDATE blood_requests SET status = 'CANCELLED', updated_at = SYSTIMESTAMP WHERE id = :id`, { id });
    await this.oracle.execute(
      `UPDATE blood_request_donors SET response = 'DECLINED' WHERE request_id = :id AND response = 'PENDING'`,
      { id });
    await this.blood.audit(me.id, 'request.cancel', 'blood_requests', id);
    return { status: 'CANCELLED' };
  }

  /** Admin/moderator review actions. */
  async moderate(me: AuthUser, id: number, action: 'approve' | 'reject' | 'verify', notes?: string) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const req = await this.getRequest(id);
    const status = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : req.status;
    await this.oracle.execute(
      `UPDATE blood_requests SET status = :st,
         verified_at = CASE WHEN :act = 'verify' THEN SYSTIMESTAMP ELSE verified_at END,
         verified_by = CASE WHEN :act = 'verify' THEN :u ELSE verified_by END,
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { st: status, act: action, u: me.id, id });
    if (action === 'approve' && req.status === 'PENDING') {
      await this.oracle.execute(
        `UPDATE blood_requests SET status = 'SEARCHING' WHERE id = :id`, { id });
      await this.fanOutEmergency(id);
    }
    await this.notifications.create(req.requesterid, 'BLOOD_REQUEST',
      `Blood request ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'verified'}`,
      `Request #${id} ${action === 'approve' ? 'is now searching for donors' : action === 'reject' ? 'was rejected' : 'was verified'}.`,
      `/blood/requests/${id}`);
    await this.blood.audit(me.id, `request.${action}`, 'blood_requests', id, notes);
    return this.get(me, id);
  }

  async assignDonor(me: AuthUser, id: number, dto: AssignDonorDto) {
    const req = await this.getRequest(id);
    if (!(await this.canManage(me, req))) throw new ForbiddenException('Not authorized');
    if (!OPEN_STATUSES.includes(req.status)) throw new BadRequestException('Request is closed');
    const donor = await this.oracle.query<{ id: number; availability: string; status: string; userid: number }>(
      `SELECT id, availability, status, user_id AS userId FROM blood_donors WHERE id = :d AND deactivated_at IS NULL`,
      { d: dto.donorId });
    if (!donor[0]) throw new NotFoundException('Donor not found');
    if (donor[0].availability !== 'AVAILABLE') throw new BadRequestException('Donor is not available');
    await this.oracle.execute(
      `MERGE INTO blood_request_donors rd
       USING (SELECT :r AS request_id, :d AS donor_id FROM dual) s
       ON (rd.request_id = s.request_id AND rd.donor_id = s.donor_id)
       WHEN MATCHED THEN UPDATE SET response = 'ASSIGNED', responded_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (id, request_id, donor_id, response, notified_at, created_at)
            VALUES (blood_req_donors_seq.NEXTVAL, :r, :d, 'ASSIGNED', SYSTIMESTAMP, SYSTIMESTAMP)`,
      { r: id, d: dto.donorId });
    await this.oracle.execute(
      `UPDATE blood_requests SET status = 'DONOR_FOUND', updated_at = SYSTIMESTAMP
       WHERE id = :id AND status IN ('SEARCHING','APPROVED','PENDING')`, { id });
    await this.notifications.create(donor[0].userid, 'BLOOD_ALERT',
      'You were assigned to a blood request',
      `Request #${id} needs ${req.bloodgroup}.`, `/blood/requests/${id}`);
    await this.blood.audit(me.id, 'request.assign', 'blood_requests', id, `donor=${dto.donorId}`);
    return this.get(me, id);
  }

  async unassignDonor(me: AuthUser, id: number, donorId: number) {
    const req = await this.getRequest(id);
    if (!(await this.canManage(me, req))) throw new ForbiddenException('Not authorized');
    await this.oracle.execute(
      `DELETE FROM blood_request_donors WHERE request_id = :r AND donor_id = :d AND response = 'ASSIGNED'`,
      { r: id, d: donorId });
    await this.blood.audit(me.id, 'request.unassign', 'blood_requests', id, `donor=${donorId}`);
    return { ok: true };
  }

  /** Donor accepts/declines an open request. */
  async respond(me: AuthUser, id: number, dto: RespondDto) {
    const donorId = await this.myDonorId(me);
    if (!donorId) throw new BadRequestException('Register as a blood donor first');
    const req = await this.getRequest(id);
    if (!OPEN_STATUSES.includes(req.status)) throw new BadRequestException('Request is closed');
    if (compatibleDonorsFor(String(req.bloodgroup)).indexOf((await this.myGroup(donorId))) === -1) {
      throw new BadRequestException('Your blood group is not compatible with this request');
    }
    const existing = await this.oracle.query<{ id: number; response: string }>(
      `SELECT id, response FROM blood_request_donors WHERE request_id = :r AND donor_id = :d`,
      { r: id, d: donorId });
    if (existing[0] && ['ACCEPTED', 'ASSIGNED'].includes(existing[0].response)) {
      throw new BadRequestException('You already responded to this request');
    }
    await this.oracle.execute(
      `MERGE INTO blood_request_donors rd
       USING (SELECT :r AS request_id, :d AS donor_id FROM dual) s
       ON (rd.request_id = s.request_id AND rd.donor_id = s.donor_id)
       WHEN MATCHED THEN UPDATE SET response = :resp, message = :msg, responded_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (id, request_id, donor_id, response, message, responded_at, created_at)
            VALUES (blood_req_donors_seq.NEXTVAL, :r, :d, :resp, :msg, SYSTIMESTAMP, SYSTIMESTAMP)`,
      { r: id, d: donorId, resp: dto.response, msg: dto.message ?? null });

    if (dto.response === 'ACCEPTED') {
      await this.oracle.execute(
        `UPDATE blood_requests SET status = 'DONOR_ACCEPTED', updated_at = SYSTIMESTAMP
         WHERE id = :id AND status IN ('SEARCHING','APPROVED','DONOR_FOUND','PENDING')`, { id });
    }
    await this.notifications.create(req.requesterid, 'BLOOD_RESPONSE',
      `Donor ${dto.response === 'ACCEPTED' ? 'accepted' : 'declined'} request #${id}`,
      dto.message ?? undefined, `/blood/requests/${id}`);
    await this.blood.audit(me.id, `request.respond_${dto.response.toLowerCase()}`, 'blood_requests', id);
    return this.get(me, id);
  }

  private async myGroup(donorId: number): Promise<string> {
    const rows = await this.oracle.query<{ bloodgroup: string }>(
      `SELECT blood_group AS bloodGroup FROM blood_donors WHERE id = :d`, { d: donorId });
    return String(rows[0]?.bloodgroup ?? '');
  }

  /** Record a donation (hospital staff, org admin, requester, or admin). */
  async recordDonation(me: AuthUser, dto: CreateDonationDto) {
    let req: BloodRequestRow | null = null;
    if (dto.requestId) {
      req = await this.getRequest(dto.requestId);
      if (!(await this.canManage(me, req))) throw new ForbiddenException('Not authorized');
    } else if (!this.isAdmin(me)) {
      // donors cannot self-report unverified donations without a request
      const donorId = await this.myDonorId(me);
      if (donorId !== dto.donorId) throw new ForbiddenException('Not authorized');
      throw new BadRequestException('Donation records require a linked blood request or admin verification');
    }
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO blood_donation_records (id, donor_id, request_id, blood_group, donated_at,
         hospital_name, donation_center, component, status, notes, created_by, created_at)
       VALUES (blood_donations_seq.NEXTVAL, :d, :r, :bg, :dt, :hn, :dc, :comp, 'PENDING', :notes, :cb, SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        d: dto.donorId, r: dto.requestId ?? null, bg: dto.bloodGroup,
        dt: dto.donatedAt ? new Date(dto.donatedAt) : new Date(),
        hn: dto.hospitalName ?? null, dc: dto.donationCenter ?? null,
        comp: dto.component ?? 'WHOLE_BLOOD', notes: dto.notes ?? null, cb: me.id,
      }));
    // update donor's last donation date
    await this.oracle.execute(
      `UPDATE blood_donors SET last_donated_at = NVL(:dt, last_donated_at), updated_at = SYSTIMESTAMP
       WHERE id = :d`, { dt: dto.donatedAt ? new Date(dto.donatedAt) : new Date(), d: dto.donorId });
    if (dto.requestId) {
      await this.oracle.execute(
        `UPDATE blood_requests SET status = 'COMPLETED', updated_at = SYSTIMESTAMP
         WHERE id = :id AND status != 'CANCELLED'`, { id: dto.requestId });
    }
    await this.blood.audit(me.id, 'donation.record', 'blood_donation_records', id);
    return { id, status: 'PENDING' };
  }

  async verifyDonation(me: AuthUser, id: number, action: 'verify' | 'reject', notes?: string) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const rows = await this.oracle.query<{ donorid: number; status: string }>(
      `SELECT donor_id AS donorId, status FROM blood_donation_records WHERE id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Donation record not found');
    const status = action === 'verify' ? 'VERIFIED' : 'REJECTED';
    await this.oracle.execute(
      `UPDATE blood_donation_records SET status = :st, verified_by = :u, verified_at = SYSTIMESTAMP,
         verification_notes = :notes WHERE id = :id`,
      { st: status, u: me.id, notes: notes ?? null, id });
    // notify donor's user
    const donor = await this.oracle.query<{ userid: number }>(
      `SELECT user_id AS userId FROM blood_donors WHERE id = :d`, { d: rows[0].donorid });
    if (donor[0]) {
      await this.notifications.create(donor[0].userid, 'BLOOD_DONATION',
        `Donation ${status.toLowerCase()}`,
        `Your donation record #${id} was ${status.toLowerCase()}.`, '/blood/history');
      // auto-issue donation certificate on verify
      if (status === 'VERIFIED') {
        const code = `NBD-${Date.now().toString(36).toUpperCase()}-${id}`;
        await this.oracle.execute(
          `INSERT INTO blood_certificates (id, certificate_code, user_id, cert_type, title, reference_id, issued_by, issued_at)
           VALUES (blood_certs_seq.NEXTVAL, :code, :u, 'DONATION', 'Verified Blood Donation', :ref, :issuer, SYSTIMESTAMP)`,
          { code, u: donor[0].userid, ref: id, issuer: me.id });
        // reward points via the shared rewards ledger — never invents value
        try {
          await this.rewards.postEntry(donor[0].userid, 10, 'EARN', 'BLOOD_DONATION', id,
            'Verified blood donation');
        } catch { /* rewards failure must not block verification */ }
      }
    }
    await this.blood.audit(me.id, `donation.${action}`, 'blood_donation_records', id, notes);
    return { id, status };
  }

  /** Emergency fan-out: notify compatible available verified donors. */
  private async fanOutEmergency(requestId: number) {
    const req = await this.getRequest(requestId);
    const groups = compatibleDonorsFor(String(req.bloodgroup));
    const donors = await this.oracle.query<{ userid: number; id: number }>(
      `SELECT d.id, d.user_id AS userId FROM blood_donors d
       LEFT JOIN blood_donor_privacy p ON p.donor_id = d.id
       WHERE d.deactivated_at IS NULL AND d.status = 'VERIFIED'
         AND d.availability = 'AVAILABLE' AND d.blood_group IN (${groups.map((g) => `'${g}'`).join(',')})
         AND (p.accept_emergency_alerts IS NULL OR p.accept_emergency_alerts = 1)
         AND (:did IS NULL OR d.district_id = :did OR d.upazila_id = :uid2)
       FETCH FIRST 200 ROWS ONLY`,
      { did: req.districtid ?? null, uid2: req.upazilaid ?? null });

    let sent = 0;
    for (const d of donors) {
      try {
        await this.notifications.create(d.userid, 'BLOOD_ALERT',
          `EMERGENCY: Blood needed — ${req.bloodgroup}`,
          `Request #${requestId} at ${req.hospitalname ?? 'a hospital'} needs ${req.bloodgroup}. Respond quickly.`,
          `/blood/requests/${requestId}`);
        sent++;
      } catch { /* per-user notify failure shouldn't abort */ }
    }
    // create PENDING response rows so donors can accept/decline
    for (const d of donors.slice(0, 50)) {
      await this.oracle.execute(
        `MERGE INTO blood_request_donors rd
         USING (SELECT :r AS request_id, :d AS donor_id FROM dual) s
         ON (rd.request_id = s.request_id AND rd.donor_id = s.donor_id)
         WHEN NOT MATCHED THEN INSERT (id, request_id, donor_id, response, notified_at, created_at)
              VALUES (blood_req_donors_seq.NEXTVAL, :r, :d, 'PENDING', SYSTIMESTAMP, SYSTIMESTAMP)`,
        { r: requestId, d: d.id });
    }
    await this.oracle.execute(
      `UPDATE blood_requests SET alert_sent_at = SYSTIMESTAMP WHERE id = :id`, { id: requestId });
    await this.blood.audit(null, 'request.alert_fanout', 'blood_requests', requestId, `notified=${sent}`);
    return { notified: sent };
  }

  /** Public-ish: requests a donor can respond to (compatible + open). */
  async eligible(me: AuthUser) {
    const donorId = await this.myDonorId(me);
    if (!donorId) return { items: [] };
    const group = await this.myGroup(donorId);
    const groups = compatibleDonorsFor(group);
    const rows = await this.oracle.query(
      `${this.requestSelect()} WHERE r.status IN (${OPEN_STATUSES.map((s) => `'${s}'`).join(',')})
         AND r.blood_group IN (${groups.map((g) => `'${g}'`).join(',')})
         AND NOT EXISTS (SELECT 1 FROM blood_request_donors rd
                         WHERE rd.request_id = r.id AND rd.donor_id = :d AND rd.response IN ('ACCEPTED','DECLINED','ASSIGNED'))
       ORDER BY r.is_emergency DESC, r.required_date ASC NULLS LAST, r.id DESC
       FETCH FIRST 50 ROWS ONLY`,
      { d: donorId });
    return { items: rows };
  }

  async report(me: AuthUser, id: number, reason: string) {
    const req = await this.getRequest(id);
    await this.blood.audit(me.id, 'request.report', 'blood_requests', id, reason);
    if (this.isAdmin(me)) {
      await this.oracle.execute(
        `UPDATE blood_requests SET status = 'REJECTED', updated_at = SYSTIMESTAMP WHERE id = :id`, { id });
    }
    return { ok: true };
  }
}
