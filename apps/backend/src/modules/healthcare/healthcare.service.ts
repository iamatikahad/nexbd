import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const DOCTOR_PUBLIC_COLS = `d.id, d.name, d.specialty, d.qualifications, d.facility_name AS facilityName,
  d.district_id AS districtId, d.upazila_id AS upazilaId, d.consultation_fee_bdt AS consultationFeeBdt,
  d.bio, d.is_verified AS isVerified, d.status,
  dist.name_en AS districtName, up.name_en AS upazilaName`;

const DOCTOR_JOINS = `FROM doctors d
  LEFT JOIN districts dist ON dist.id = d.district_id
  LEFT JOIN upazilas up ON up.id = d.upazila_id`;

@Injectable()
export class HealthcareService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- directory (public browse) ----------
  async listDoctors(q?: { specialty?: string; districtId?: number; upazilaId?: number }) {
    return this.oracle.query(
      `SELECT ${DOCTOR_PUBLIC_COLS} ${DOCTOR_JOINS}
       WHERE d.status = 'ACTIVE' AND d.deleted_at IS NULL
         AND (:sp IS NULL OR UPPER(d.specialty) LIKE UPPER('%' || :sp || '%'))
         AND (:did IS NULL OR d.district_id = :did)
         AND (:uid2 IS NULL OR d.upazila_id = :uid2)
       ORDER BY d.is_verified DESC, d.name
       FETCH FIRST 100 ROWS ONLY`,
      { sp: q?.specialty ?? null, did: q?.districtId ?? null, uid2: q?.upazilaId ?? null },
    );
  }

  async getDoctor(id: number) {
    const rows = await this.oracle.query(
      `SELECT ${DOCTOR_PUBLIC_COLS}, d.user_id AS userId, d.created_at AS createdAt ${DOCTOR_JOINS}
       WHERE d.id = :id AND d.deleted_at IS NULL`,
      { id },
    );
    if (!rows[0]) throw new NotFoundException('Doctor not found');
    return rows[0];
  }

  async listHospitals(q?: { districtId?: number; emergency?: boolean }) {
    return this.oracle.query(
      `SELECT h.id, h.name, h.hospital_type AS hospitalType, h.address, h.district_id AS districtId,
              h.upazila_id AS upazilaId, h.phone, h.lat, h.lng, h.has_emergency AS hasEmergency,
              h.is_verified AS isVerified, dist.name_en AS districtName, up.name_en AS upazilaName
       FROM hospitals h
       LEFT JOIN districts dist ON dist.id = h.district_id
       LEFT JOIN upazilas up ON up.id = h.upazila_id
       WHERE h.status = 'ACTIVE'
         AND (:did IS NULL OR h.district_id = :did)
         AND (:emg IS NULL OR h.has_emergency = :emg)
       ORDER BY h.is_verified DESC, h.name FETCH FIRST 100 ROWS ONLY`,
      { did: q?.districtId ?? null, emg: q?.emergency ? 1 : null },
    );
  }

  async listDiagnostics(q?: { districtId?: number }) {
    return this.oracle.query(
      `SELECT c.id, c.name, c.address, c.district_id AS districtId, c.upazila_id AS upazilaId,
              c.phone, c.services, c.is_verified AS isVerified,
              dist.name_en AS districtName, up.name_en AS upazilaName
       FROM diagnostic_centers c
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN upazilas up ON up.id = c.upazila_id
       WHERE c.status = 'ACTIVE' AND (:did IS NULL OR c.district_id = :did)
       ORDER BY c.is_verified DESC, c.name FETCH FIRST 100 ROWS ONLY`,
      { did: q?.districtId ?? null },
    );
  }

  // ---------- doctor profile management (self or admin) ----------
  async myDoctorProfile(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT d.*, dist.name_en AS districtName, up.name_en AS upazilaName ${DOCTOR_JOINS}
       WHERE d.user_id = :u AND d.deleted_at IS NULL`,
      { u: me.id },
    );
    return rows[0] ?? null;
  }

  async upsertDoctorProfile(me: AuthUser, dto: {
    name?: string; specialty?: string; qualifications?: string; facilityName?: string;
    districtId?: number; upazilaId?: number; consultationFeeBdt?: number;
    bio?: string; isVerified?: boolean;
  }) {
    const existing = await this.myDoctorProfile(me);
    const verified = this.isAdmin(me) && dto.isVerified !== undefined
      ? (dto.isVerified ? 1 : 0)
      : (existing as { is_verified?: number } | null)?.is_verified ?? 0;
    if (existing) {
      await this.oracle.execute(
        `UPDATE doctors SET name = :name, specialty = :specialty, qualifications = :qual,
           facility_name = :fac, district_id = :did, upazila_id = :uid2,
           consultation_fee_bdt = :fee, bio = :bio, is_verified = :ver, updated_at = SYSTIMESTAMP
         WHERE id = :id`,
        {
          name: dto.name ?? (existing as { name: string }).name,
          specialty: dto.specialty ?? (existing as { specialty: string }).specialty,
          qual: dto.qualifications ?? null, fac: dto.facilityName ?? null,
          did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          fee: dto.consultationFeeBdt ?? 0, bio: dto.bio ?? null, ver: verified,
          id: (existing as { id: number }).id,
        },
      );
      return { id: (existing as { id: number }).id, updated: true };
    }
    if (!dto.name || !dto.specialty) {
      throw new BadRequestException('name and specialty are required');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO doctors (id, user_id, name, specialty, qualifications, facility_name,
           district_id, upazila_id, consultation_fee_bdt, bio, is_verified, status, created_at)
         VALUES (doctors_seq.NEXTVAL, :u, :name, :specialty, :qual, :fac, :did, :uid2,
           :fee, :bio, :ver, 'PENDING', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, name: dto.name, specialty: dto.specialty, qual: dto.qualifications ?? null,
          fac: dto.facilityName ?? null, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          fee: dto.consultationFeeBdt ?? 0, bio: dto.bio ?? null, ver: verified,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async setDoctorStatus(me: AuthUser, doctorId: number, status: string) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    if (!['ACTIVE', 'SUSPENDED', 'REJECTED'].includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    const n = await this.oracle.execute(
      `UPDATE doctors SET status = :s, updated_at = SYSTIMESTAMP WHERE id = :id AND deleted_at IS NULL`,
      { s: status, id: doctorId });
    if (!n) throw new NotFoundException('Doctor not found');
    return { id: doctorId, status };
  }

  // ---------- appointments ----------
  async bookAppointment(me: AuthUser, dto: {
    doctorId?: number; hospitalId?: number; diagnosticId?: number;
    apptType?: string; scheduledAt: string; reason?: string; feeBdt?: number;
  }) {
    if (!dto.scheduledAt) throw new BadRequestException('scheduledAt is required');
    const when = new Date(dto.scheduledAt);
    if (Number.isNaN(when.getTime())) throw new BadRequestException('Invalid scheduledAt');
    if (when.getTime() < Date.now() - 60_000) throw new BadRequestException('Appointment must be in the future');
    const type = dto.apptType === 'VIDEO' ? 'VIDEO' : 'IN_PERSON';
    const targets = [dto.doctorId, dto.hospitalId, dto.diagnosticId].filter(Boolean).length;
    if (targets !== 1) throw new BadRequestException('Provide exactly one of doctorId, hospitalId or diagnosticId');
    if (dto.doctorId) {
      const doc = await this.oracle.query<{ status: string }>(
        `SELECT status FROM doctors WHERE id = :id AND deleted_at IS NULL`, { id: dto.doctorId });
      if (!doc[0] || doc[0].status !== 'ACTIVE') throw new BadRequestException('Doctor is not available');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO health_appointments (id, patient_id, doctor_id, hospital_id, diagnostic_id,
           appt_type, scheduled_at, reason, status, fee_bdt, created_at)
         VALUES (health_appointments_seq.NEXTVAL, :u, :doc, :hosp, :diag, :type, :when,
           :reason, 'REQUESTED', :fee, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, doc: dto.doctorId ?? null, hosp: dto.hospitalId ?? null,
          diag: dto.diagnosticId ?? null, type, when, reason: dto.reason ?? null,
          fee: dto.feeBdt ?? 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'REQUESTED' };
  }

  async myAppointments(me: AuthUser) {
    return this.oracle.query(
      `SELECT a.*, d.name AS doctorName, d.specialty, h.name AS hospitalName,
              dc.name AS diagnosticName, dist.name_en AS districtName
       FROM health_appointments a
       LEFT JOIN doctors d ON d.id = a.doctor_id
       LEFT JOIN hospitals h ON h.id = a.hospital_id
       LEFT JOIN diagnostic_centers dc ON dc.id = a.diagnostic_id
       LEFT JOIN districts dist ON dist.id = NVL(d.district_id, NVL(h.district_id, dc.district_id))
       WHERE a.patient_id = :u ORDER BY a.scheduled_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
  }

  async doctorAppointments(me: AuthUser) {
    const profile = await this.myDoctorProfile(me);
    if (!profile) throw new ForbiddenException('No doctor profile');
    return this.oracle.query(
      `SELECT a.*, u.display_name AS patientName, u.phone AS patientPhone
       FROM health_appointments a JOIN users u ON u.id = a.patient_id
       WHERE a.doctor_id = :did ORDER BY a.scheduled_at DESC FETCH FIRST 200 ROWS ONLY`,
      { did: (profile as { id: number }).id },
    );
  }

  async updateAppointment(me: AuthUser, id: number, dto: { status?: string; meetingRef?: string }) {
    const rows = await this.oracle.query<{
      id: number; patient_id: number; doctor_id: number | null; status: string;
    }>(
      `SELECT id, patient_id, doctor_id, status FROM health_appointments WHERE id = :id`, { id });
    const appt = rows[0];
    if (!appt) throw new NotFoundException('Appointment not found');
    const isPatient = appt.patient_id === me.id;
    const profile = appt.doctor_id ? await this.myDoctorProfile(me) : null;
    const isDoctor = profile && Number((profile as { id: number }).id) === appt.doctor_id;
    if (!isPatient && !isDoctor && !this.isAdmin(me)) throw new ForbiddenException('Not allowed');
    if (dto.status) {
      const allowed = isPatient
        ? ['CANCELLED']
        : isDoctor || this.isAdmin(me)
          ? ['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']
          : [];
      if (!allowed.includes(dto.status)) throw new ForbiddenException(`Cannot set status ${dto.status}`);
      await this.oracle.execute(
        `UPDATE health_appointments SET status = :s, updated_at = SYSTIMESTAMP WHERE id = :id`,
        { s: dto.status, id });
    }
    if (dto.meetingRef && (isDoctor || this.isAdmin(me))) {
      await this.oracle.execute(
        `UPDATE health_appointments SET meeting_ref = :m, updated_at = SYSTIMESTAMP WHERE id = :id`,
        { m: dto.meetingRef, id });
    }
    return { id, status: dto.status ?? appt.status };
  }

  // ---------- health records (private by default) ----------
  async myRecords(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, record_type AS recordType, title, description, media_id AS mediaId,
              visibility, created_at AS createdAt, updated_at AS updatedAt
       FROM health_records WHERE patient_id = :u AND deleted_at IS NULL
       ORDER BY created_at DESC FETCH FIRST 200 ROWS ONLY`,
      { u: me.id },
    );
  }

  async addRecord(me: AuthUser, dto: {
    recordType: string; title: string; description?: string; mediaId?: number; visibility?: string;
  }) {
    if (!dto.recordType || !dto.title) throw new BadRequestException('recordType and title are required');
    const vis = dto.visibility === 'CARE_TEAM' ? 'CARE_TEAM' : 'PRIVATE';
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO health_records (id, patient_id, record_type, title, description, media_id,
           visibility, created_at)
         VALUES (health_records_seq.NEXTVAL, :u, :rt, :t, :d, :m, :v, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, rt: dto.recordType.slice(0, 50), t: dto.title.slice(0, 300),
          d: dto.description ?? null, m: dto.mediaId ?? null, v: vis,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async deleteRecord(me: AuthUser, id: number) {
    const n = await this.oracle.execute(
      `UPDATE health_records SET deleted_at = SYSTIMESTAMP WHERE id = :id AND patient_id = :u`,
      { id, u: me.id });
    if (!n) throw new NotFoundException('Record not found');
    return { deleted: true };
  }

  // ---------- prescriptions ----------
  async myPrescriptions(me: AuthUser) {
    return this.oracle.query(
      `SELECT p.id, p.appointment_id AS appointmentId, p.items, p.notes, p.status,
              p.created_at AS createdAt, d.name AS doctorName, d.specialty
       FROM prescriptions p LEFT JOIN doctors d ON d.id = p.doctor_id
       WHERE p.patient_id = :u ORDER BY p.created_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
  }

  async issuePrescription(me: AuthUser, dto: {
    appointmentId?: number; patientId: number; items: unknown; notes?: string;
  }) {
    const profile = await this.myDoctorProfile(me);
    const isAdmin = this.isAdmin(me);
    if (!profile && !isAdmin) throw new ForbiddenException('Only doctors or admins can issue prescriptions');
    if (dto.appointmentId) {
      const appt = await this.oracle.query<{ patient_id: number; doctor_id: number | null }>(
        `SELECT patient_id, doctor_id FROM health_appointments WHERE id = :id`, { id: dto.appointmentId });
      if (!appt[0]) throw new NotFoundException('Appointment not found');
      const doctorId = profile ? Number((profile as { id: number }).id) : null;
      if (!isAdmin && appt[0].doctor_id !== doctorId) {
        throw new ForbiddenException('Not your appointment');
      }
      if (Number(appt[0].patient_id) !== Number(dto.patientId)) {
        throw new BadRequestException('patientId does not match appointment');
      }
    }
    const items = typeof dto.items === 'string' ? dto.items : JSON.stringify(dto.items ?? []);
    if (!items || items === '[]' || items === '""') throw new BadRequestException('items required');
    const doctorId = profile ? Number((profile as { id: number }).id) : null;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO prescriptions (id, appointment_id, patient_id, doctor_id, items, notes, status, created_at)
         VALUES (prescriptions_seq.NEXTVAL, :a, :p, :d, :items, :notes, 'ISSUED', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          a: dto.appointmentId ?? null, p: dto.patientId, d: doctorId,
          items, notes: dto.notes ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  // ---------- consents ----------
  async myConsents(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, scope, granted, granted_at AS grantedAt, revoked_at AS revokedAt
       FROM health_consents WHERE user_id = :u`,
      { u: me.id },
    );
  }

  async setConsent(me: AuthUser, scope: string, granted: boolean) {
    if (!scope || scope.length > 50) throw new BadRequestException('Invalid scope');
    if (granted) {
      await this.oracle.execute(
        `MERGE INTO health_consents c
         USING (SELECT :u AS user_id, :scope AS scope FROM dual) s
         ON (c.user_id = s.user_id AND c.scope = s.scope)
         WHEN MATCHED THEN UPDATE SET c.granted = 1, c.granted_at = SYSTIMESTAMP, c.revoked_at = NULL
         WHEN NOT MATCHED THEN INSERT (id, user_id, scope, granted, granted_at)
              VALUES (health_consents_seq.NEXTVAL, :u, :scope, 1, SYSTIMESTAMP)`,
        { u: me.id, scope });
    } else {
      await this.oracle.execute(
        `UPDATE health_consents SET granted = 0, revoked_at = SYSTIMESTAMP
         WHERE user_id = :u AND scope = :scope`,
        { u: me.id, scope });
    }
    return { scope, granted };
  }
}
