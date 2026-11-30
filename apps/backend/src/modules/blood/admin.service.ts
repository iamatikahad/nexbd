import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { BloodService } from './blood.service';
import { VerifyRejectDto } from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class AdminService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
    private readonly blood: BloodService,
  ) {}

  private requireAdmin(me: AuthUser) {
    if (!me.roles.some((r) => ADMIN_ROLES.includes(r))) {
      throw new ForbiddenException('Admin only');
    }
  }

  async stats(me: AuthUser) {
    this.requireAdmin(me);
    const [s] = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM blood_donors WHERE deactivated_at IS NULL) AS totalDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE status = 'VERIFIED') AS verifiedDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE status = 'PENDING') AS pendingDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE status = 'SUSPENDED') AS suspendedDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE availability = 'AVAILABLE') AS availableDonors,
        (SELECT COUNT(*) FROM blood_requests) AS totalRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE status = 'PENDING') AS pendingRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE is_emergency = 1 AND status NOT IN ('COMPLETED','CANCELLED','REJECTED','EXPIRED')) AS emergencyRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE status = 'COMPLETED') AS completedRequests,
        (SELECT COUNT(*) FROM blood_donation_records WHERE status = 'VERIFIED') AS verifiedDonations,
        (SELECT COUNT(*) FROM blood_donation_records WHERE status = 'PENDING') AS pendingDonations,
        (SELECT COUNT(*) FROM blood_organizations) AS organizations,
        (SELECT COUNT(*) FROM blood_organizations WHERE status = 'PENDING') AS pendingOrgs,
        (SELECT COUNT(*) FROM blood_camps) AS camps,
        (SELECT COUNT(*) FROM blood_camps WHERE status = 'PENDING') AS pendingCamps,
        (SELECT COUNT(*) FROM blood_banks) AS bloodBanks,
        (SELECT COUNT(*) FROM blood_banks WHERE status = 'PENDING') AS pendingBanks,
        (SELECT COUNT(*) FROM blood_units WHERE status = 'AVAILABLE' AND screening_status = 'PASSED') AS availableUnits,
        (SELECT COUNT(*) FROM blood_units WHERE expiry_at <= TRUNC(SYSDATE) + 7 AND status = 'AVAILABLE') AS expiringUnits
       FROM dual`);
    const byGroup = await this.oracle.query<{ bloodgroup: string; c: number }>(
      `SELECT blood_group AS bloodGroup, COUNT(*) AS c FROM blood_donors
       WHERE deactivated_at IS NULL GROUP BY blood_group ORDER BY c DESC`);
    const byDistrict = await this.oracle.query<{ districtname: string; c: number }>(
      `SELECT NVL(dist.name_en, 'Unknown') AS districtName, COUNT(*) AS c
       FROM blood_donors d LEFT JOIN districts dist ON dist.id = d.district_id
       WHERE d.deactivated_at IS NULL GROUP BY dist.name_en ORDER BY c DESC FETCH FIRST 10 ROWS ONLY`);
    const monthly = await this.oracle.query<{ ym: string; c: number }>(
      `SELECT TO_CHAR(created_at, 'YYYY-MM') AS ym, COUNT(*) AS c
       FROM blood_donation_records WHERE status = 'VERIFIED'
       GROUP BY TO_CHAR(created_at, 'YYYY-MM') ORDER BY ym DESC FETCH FIRST 12 ROWS ONLY`);
    return {
      stats: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v ?? 0)])),
      bloodGroupDistribution: byGroup.map((g) => ({ bloodGroup: g.bloodgroup, count: Number(g.c) })),
      topDistricts: byDistrict.map((d) => ({ district: d.districtname, count: Number(d.c) })),
      monthlyDonations: monthly.map((m) => ({ month: m.ym, count: Number(m.c) })),
    };
  }

  async donorQueue(me: AuthUser, opts: { status?: string; page?: number; limit?: number } = {}) {
    this.requireAdmin(me);
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(50, opts.limit ?? 20);
    const where = `WHERE (:st IS NULL OR d.status = :st)`;
    const binds = { st: opts.status ?? null, off: (page - 1) * limit, lim: limit };
    const rows = await this.oracle.query(
      `SELECT d.id, d.user_id AS userId, d.blood_group AS bloodGroup, d.status, d.availability,
              d.full_name AS fullName, d.phone, d.email, d.last_donated_at AS lastDonatedAt,
              d.verified_at AS verifiedAt, d.verification_notes AS verificationNotes,
              d.created_at AS createdAt, u.display_name AS displayName, u.avatar_url AS avatarUrl,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              (SELECT COUNT(*) FROM blood_donation_records dr WHERE dr.donor_id = d.id AND dr.status = 'VERIFIED') AS donationCount
       FROM blood_donors d JOIN users u ON u.id = d.user_id
       LEFT JOIN districts dist ON dist.id = d.district_id
       LEFT JOIN upazilas up ON up.id = d.upazila_id
       ${where} ORDER BY CASE WHEN d.status = 'PENDING' THEN 0 WHEN d.status = 'SUSPENDED' THEN 1 ELSE 2 END, d.id DESC
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`, binds);
    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_donors d ${where}`, { st: opts.status ?? null });
    return { items: rows, page, limit, total: Number(total?.c ?? 0) };
  }

  async moderateDonor(me: AuthUser, donorId: number, action: 'verify' | 'reject' | 'suspend' | 'restore', dto?: VerifyRejectDto) {
    this.requireAdmin(me);
    const donor = await this.oracle.query<{ userid: number; status: string }>(
      `SELECT user_id AS userId, status FROM blood_donors WHERE id = :id`, { id: donorId });
    if (!donor[0]) throw new NotFoundException('Donor not found');
    const status = { verify: 'VERIFIED', reject: 'REJECTED', suspend: 'SUSPENDED', restore: 'PENDING' }[action];
    const verified = action === 'verify';
    await this.oracle.execute(
      `UPDATE blood_donors SET status = :st,
         verified_at = CASE WHEN :vf = 1 THEN SYSTIMESTAMP ELSE verified_at END,
         verified_by = CASE WHEN :vf = 1 THEN :u ELSE verified_by END,
         verification_notes = NVL(:notes, verification_notes),
         availability = NVL(:avail, availability),
         available = NVL(:avFlag, available),
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        st: status, vf: verified ? 1 : 0, u: me.id, notes: dto?.notes ?? null, id: donorId,
        avail: action === 'suspend' ? 'INACTIVE' : action === 'restore' ? 'AVAILABLE' : undefined,
        avFlag: action === 'suspend' ? 0 : action === 'restore' ? 1 : undefined,
      });
    await this.notifications.create(donor[0].userid, 'BLOOD_DONOR',
      `Donor profile ${status.toLowerCase()}`,
      `Your blood donor profile was ${status.toLowerCase()}${dto?.notes ? `: ${dto.notes}` : ''}.`,
      '/blood/profile');
    await this.blood.audit(me.id, `donor.${action}`, 'blood_donors', donorId, dto?.notes);
    return { id: donorId, status };
  }

  async donationQueue(me: AuthUser, opts: { status?: string } = {}) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT dr.id, dr.donor_id AS donorId, dr.request_id AS requestId, dr.blood_group AS bloodGroup,
              dr.donated_at AS donatedAt, dr.hospital_name AS hospitalName,
              dr.donation_center AS donationCenter, dr.component, dr.status, dr.notes,
              dr.created_at AS createdAt, d.user_id AS donorUserId,
              u.display_name AS donorName,
              r.patient_name AS patientName
       FROM blood_donation_records dr
       JOIN blood_donors d ON d.id = dr.donor_id
       JOIN users u ON u.id = d.user_id
       LEFT JOIN blood_requests r ON r.id = dr.request_id
       WHERE (:st IS NULL OR dr.status = :st)
       ORDER BY CASE WHEN dr.status = 'PENDING' THEN 0 ELSE 1 END, dr.id DESC
       FETCH FIRST 100 ROWS ONLY`,
      { st: opts.status ?? null });
  }

  async requestQueue(me: AuthUser, opts: { status?: string } = {}) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT r.id, r.patient_name AS patientName, r.blood_group AS bloodGroup,
              r.units_needed AS unitsNeeded, r.status, r.is_emergency AS isEmergency,
              r.priority, r.request_type AS requestType, r.hospital_name AS hospitalName,
              r.requester_id AS requesterId, r.created_at AS createdAt,
              u.display_name AS requesterName, dist.name_en AS districtName
       FROM blood_requests r JOIN users u ON u.id = r.requester_id
       LEFT JOIN districts dist ON dist.id = r.district_id
       WHERE (:st IS NULL OR r.status = :st)
       ORDER BY r.is_emergency DESC, r.id DESC FETCH FIRST 100 ROWS ONLY`,
      { st: opts.status ?? null });
  }

  async auditLogs(me: AuthUser, opts: { entity?: string; entityId?: number; limit?: number } = {}) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT l.id, l.actor_id AS actorId, u.display_name AS actorName, l.action, l.entity,
              l.entity_id AS entityId, l.details, l.created_at AS createdAt
       FROM blood_audit_logs l LEFT JOIN users u ON u.id = l.actor_id
       WHERE (:ent IS NULL OR l.entity = :ent) AND (:eid IS NULL OR l.entity_id = :eid)
       ORDER BY l.id DESC FETCH FIRST :lim ROWS ONLY`,
      { ent: opts.entity ?? null, eid: opts.entityId ?? null, lim: Math.min(200, opts.limit ?? 50) });
  }

  /** CSV report for donations in a date range. */
  async donationsReport(me: AuthUser, opts: { from?: string; to?: string; bloodGroup?: string } = {}) {
    this.requireAdmin(me);
    return this.oracle.query(
      `SELECT dr.id, dr.donor_id AS donorId, dr.blood_group AS bloodGroup, dr.donated_at AS donatedAt,
              dr.hospital_name AS hospitalName, dr.donation_center AS donationCenter,
              dr.component, dr.status, u.display_name AS donorName, d.phone AS donorPhone
       FROM blood_donation_records dr
       JOIN blood_donors d ON d.id = dr.donor_id
       JOIN users u ON u.id = d.user_id
       WHERE dr.status = 'VERIFIED'
         AND (:dfrom IS NULL OR TRUNC(dr.donated_at) >= TRUNC(TO_DATE(:dfrom, 'YYYY-MM-DD')))
         AND (:dto IS NULL OR TRUNC(dr.donated_at) <= TRUNC(TO_DATE(:dto, 'YYYY-MM-DD')))
         AND (:bg IS NULL OR dr.blood_group = :bg)
       ORDER BY dr.donated_at DESC FETCH FIRST 5000 ROWS ONLY`,
      { dfrom: opts.from ?? null, dto: opts.to ?? null, bg: opts.bloodGroup ?? null });
  }
}
