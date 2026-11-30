import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { BloodService } from './blood.service';
import { AddStaffDto } from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class HospitalsService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
    private readonly blood: BloodService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  private async staffRole(me: AuthUser, hospitalId: number): Promise<string | null> {
    const rows = await this.oracle.query<{ role: string }>(
      `SELECT role FROM blood_hospital_staff
       WHERE hospital_id = :h AND user_id = :u AND status = 'APPROVED'`,
      { h: hospitalId, u: me.id });
    return rows[0]?.role ?? null;
  }

  async myHospitals(me: AuthUser) {
    return this.oracle.query(
      `SELECT s.hospital_id AS hospitalId, s.role, h.name, h.status AS hospitalStatus,
              h.is_verified AS isVerified, h.district_id AS districtId,
              dist.name_en AS districtName
       FROM blood_hospital_staff s JOIN hospitals h ON h.id = s.hospital_id
       LEFT JOIN districts dist ON dist.id = h.district_id
       WHERE s.user_id = :u AND s.status = 'APPROVED'`,
      { u: me.id });
  }

  async addStaff(me: AuthUser, hospitalId: number, dto: AddStaffDto) {
    const role = await this.staffRole(me, hospitalId);
    if (!this.isAdmin(me) && role !== 'ADMIN') throw new ForbiddenException('Hospital admin only');
    await this.oracle.execute(
      `MERGE INTO blood_hospital_staff s
       USING (SELECT :h AS hospital_id, :u AS user_id FROM dual) x
       ON (s.hospital_id = x.hospital_id AND s.user_id = x.user_id)
       WHEN MATCHED THEN UPDATE SET status = 'APPROVED', role = :role
       WHEN NOT MATCHED THEN INSERT (id, hospital_id, user_id, role, status, approved_by, approved_at, created_at)
            VALUES (blood_hosp_staff_seq.NEXTVAL, :h, :u, :role, 'APPROVED', :approver, SYSTIMESTAMP, SYSTIMESTAMP)`,
      { h: hospitalId, u: dto.userId, role: dto.role ?? 'STAFF', approver: me.id });
    await this.notifications.create(dto.userId, 'BLOOD_HOSPITAL',
      'Hospital staff access granted',
      `You were added as ${dto.role ?? 'STAFF'} at hospital #${hospitalId}.`,
      '/blood/hospitals');
    await this.blood.audit(me.id, 'hospital.staff_add', 'hospitals', hospitalId, `user=${dto.userId}`);
    return { ok: true };
  }

  async hospitalRequests(me: AuthUser, hospitalId: number, opts: { status?: string; page?: number; limit?: number } = {}) {
    const role = await this.staffRole(me, hospitalId);
    if (!this.isAdmin(me) && !role) throw new ForbiddenException('Hospital staff only');
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(50, opts.limit ?? 20);
    const rows = await this.oracle.query(
      `SELECT r.id, r.patient_name AS patientName, r.blood_group AS bloodGroup,
              r.units_needed AS unitsNeeded, r.component, r.status, r.is_emergency AS isEmergency,
              r.priority, r.required_date AS requiredDate, r.required_time AS requiredTime,
              r.contact_person AS contactPerson, r.contact_phone AS contactPhone,
              r.requester_id AS requesterId, r.created_at AS createdAt,
              u.display_name AS requesterName
       FROM blood_requests r JOIN users u ON u.id = r.requester_id
       WHERE r.hospital_id = :h ${opts.status ? 'AND r.status = :st' : ''}
       ORDER BY r.is_emergency DESC, r.id DESC
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`,
      { h: hospitalId, ...(opts.status ? { st: opts.status } : {}), off: (page - 1) * limit, lim: limit });
    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_requests WHERE hospital_id = :h ${opts.status ? 'AND status = :st' : ''}`,
      { h: hospitalId, ...(opts.status ? { st: opts.status } : {}) });
    return { items: rows, page, limit, total: Number(total?.c ?? 0) };
  }

  async hospitalDashboard(me: AuthUser, hospitalId: number) {
    const role = await this.staffRole(me, hospitalId);
    if (!this.isAdmin(me) && !role) throw new ForbiddenException('Hospital staff only');
    const [stats] = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM blood_requests WHERE hospital_id = :h) AS totalRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE hospital_id = :h AND status IN ('PENDING','SEARCHING','DONOR_FOUND','DONOR_ACCEPTED','DONATION_ARRANGED')) AS activeRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE hospital_id = :h AND is_emergency = 1 AND status NOT IN ('COMPLETED','CANCELLED','REJECTED')) AS emergencyRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE hospital_id = :h AND status = 'COMPLETED') AS completedRequests,
        (SELECT COUNT(*) FROM blood_donation_records dr JOIN blood_requests r ON r.id = dr.request_id
          WHERE r.hospital_id = :h AND dr.status = 'VERIFIED') AS verifiedDonations
       FROM dual`, { h: hospitalId });
    const recent = await this.oracle.query(
      `SELECT id, patient_name AS patientName, blood_group AS bloodGroup, status,
              is_emergency AS isEmergency, created_at AS createdAt
       FROM blood_requests WHERE hospital_id = :h ORDER BY id DESC FETCH FIRST 8 ROWS ONLY`,
      { h: hospitalId });
    return { stats, recent };
  }
}
