import { Injectable } from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

/** Universal donor / recipient compatibility (RBC). */
const COMPAT: Record<string, string[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

export function compatibleDonorsFor(group: string): string[] {
  return COMPAT[group] ?? [];
}

export interface DonorProfile extends Record<string, unknown> {
  id: number;
  userId?: number;
  bloodGroup?: string;
  availability?: string;
  status?: string;
  verifiedDonationCount?: number;
  privacy?: Record<string, unknown> | null;
  deactivatedAt?: string | null;
}

@Injectable()
export class BloodService {
  constructor(private readonly oracle: OracleService) {}

  async audit(actorId: number | null, action: string, entity: string, entityId?: number, details?: string) {
    await this.oracle.execute(
      `INSERT INTO blood_audit_logs (id, actor_id, action, entity, entity_id, details, created_at)
       VALUES (blood_audit_seq.NEXTVAL, :a, :act, :ent, :eid, :det, SYSTIMESTAMP)`,
      { a: actorId ?? null, act: action, ent: entity, eid: entityId ?? null, det: details ?? null },
    );
  }

  /** Load donor row joined with user + privacy for the current user. */
  async myDonor(me: AuthUser): Promise<DonorProfile | null> {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT d.id, d.user_id AS userId, d.blood_group AS bloodGroup, d.district_id AS districtId,
              d.upazila_id AS upazilaId, d.last_donated_at AS lastDonatedAt,
              d.available, d.full_name AS fullName, d.phone, d.email, d.division,
              d.union_name AS unionName, d.area, d.emergency_contact_name AS emergencyContactName,
              d.emergency_contact_phone AS emergencyContactPhone, d.org_id AS orgId,
              d.availability, d.status, d.verified_at AS verifiedAt,
              d.verification_notes AS verificationNotes, d.consent_given_at AS consentGivenAt,
              d.lat, d.lng, d.notes, d.deactivated_at AS deactivatedAt,
              d.created_at AS createdAt, d.updated_at AS updatedAt,
              u.display_name AS displayName, u.avatar_url AS avatarUrl, u.username,
              dist.name_en AS districtName, dist.division AS districtDivision,
              up.name_en AS upazilaName,
              o.name AS orgName
       FROM blood_donors d
       JOIN users u ON u.id = d.user_id
       LEFT JOIN districts dist ON dist.id = d.district_id
       LEFT JOIN upazilas up ON up.id = d.upazila_id
       LEFT JOIN blood_organizations o ON o.id = d.org_id
       WHERE d.user_id = :u`,
      { u: me.id },
    );
    const donor = rows[0];
    if (!donor) return null;
    const priv = await this.oracle.query<Record<string, unknown>>(
      `SELECT * FROM blood_donor_privacy WHERE donor_id = :d`, { d: donor.id });
    const donations = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_donation_records WHERE donor_id = :d AND status = 'VERIFIED'`,
      { d: donor.id });
    return { ...donor, id: Number(donor.id), privacy: priv[0] ?? null, verifiedDonationCount: Number(donations[0]?.c ?? 0) };
  }

  async myPrivacy(me: AuthUser) {
    const donor = await this.myDonor(me);
    if (!donor) return null;
    return this.oracle.query(
      `SELECT * FROM blood_donor_privacy WHERE donor_id = :d`, { d: (donor as { id: number }).id });
  }

  /** Dashboard stats scoped by role. */
  async dashboard(me: AuthUser) {
    const isAdmin = me.roles.includes('SUPER_ADMIN') || me.roles.includes('ADMIN');
    const donor = await this.myDonor(me);
    const [totals] = await this.oracle.query<Record<string, unknown>>(
      `SELECT
        (SELECT COUNT(*) FROM blood_donors WHERE status != 'DEACTIVATED' AND deactivated_at IS NULL) AS totalDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE status = 'VERIFIED') AS verifiedDonors,
        (SELECT COUNT(*) FROM blood_donors WHERE availability = 'AVAILABLE' AND status = 'VERIFIED') AS availableDonors,
        (SELECT COUNT(*) FROM blood_requests) AS totalRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE status IN ('PENDING','PENDING_VERIFICATION','APPROVED','SEARCHING','DONOR_FOUND','DONOR_ACCEPTED','DONATION_ARRANGED')) AS activeRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE is_emergency = 1 AND status NOT IN ('COMPLETED','CANCELLED','REJECTED','EXPIRED')) AS emergencyRequests,
        (SELECT COUNT(*) FROM blood_requests WHERE status = 'COMPLETED') AS completedRequests,
        (SELECT COUNT(*) FROM blood_donation_records WHERE status = 'VERIFIED') AS verifiedDonations,
        (SELECT COUNT(*) FROM blood_organizations WHERE status = 'VERIFIED') AS organizations,
        (SELECT COUNT(*) FROM blood_camps WHERE status IN ('APPROVED','PUBLISHED')) AS upcomingCamps
       FROM dual`,
    );
    const byGroup = await this.oracle.query<{ bloodgroup: string; c: number }>(
      `SELECT blood_group AS bloodGroup, COUNT(*) AS c FROM blood_donors
       WHERE status = 'VERIFIED' GROUP BY blood_group ORDER BY c DESC`,
    );
    const myRequests = await this.oracle.query(
      `SELECT id, patient_name AS patientName, blood_group AS bloodGroup, units_needed AS unitsNeeded,
              status, is_emergency AS isEmergency, priority, required_date AS requiredDate,
              hospital_name AS hospitalName, district_id AS districtId, created_at AS createdAt
       FROM blood_requests WHERE requester_id = :u ORDER BY id DESC FETCH FIRST 8 ROWS ONLY`,
      { u: me.id },
    );
    const myResponses = donor
      ? await this.oracle.query(
          `SELECT r.id AS requestId, r.patient_name AS patientName, r.blood_group AS bloodGroup,
                  r.status AS requestStatus, rd.response, rd.responded_at AS respondedAt,
                  r.required_date AS requiredDate, r.hospital_name AS hospitalName
           FROM blood_request_donors rd JOIN blood_requests r ON r.id = rd.request_id
           WHERE rd.donor_id = :d ORDER BY rd.id DESC FETCH FIRST 8 ROWS ONLY`,
          { d: (donor as { id: number }).id })
      : [];
    const upcomingCamps = await this.oracle.query(
      `SELECT c.id, c.title, c.camp_date AS campDate, c.venue, c.district_id AS districtId,
              dist.name_en AS districtName, o.name AS orgName, c.capacity,
              (SELECT COUNT(*) FROM blood_camp_registrations cr WHERE cr.camp_id = c.id AND cr.status != 'CANCELLED') AS registered
       FROM blood_camps c
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN blood_organizations o ON o.id = c.org_id
       WHERE c.status = 'PUBLISHED' AND c.camp_date >= TRUNC(SYSDATE)
       ORDER BY c.camp_date FETCH FIRST 6 ROWS ONLY`,
    );
    const recentRequests = isAdmin
      ? await this.oracle.query(
          `SELECT r.id, r.patient_name AS patientName, r.blood_group AS bloodGroup, r.status,
                  r.is_emergency AS isEmergency, r.requester_id AS requesterId, r.created_at AS createdAt
           FROM blood_requests r ORDER BY r.id DESC FETCH FIRST 8 ROWS ONLY`)
      : [];
    return {
      isAdmin,
      isDonor: !!donor,
      donor: donor
        ? { id: (donor as { id: number }).id, bloodGroup: donor.bloodgroup, availability: donor.availability, status: donor.status, verifiedDonationCount: donor.verifiedDonationCount }
        : null,
      totals: {
        totalDonors: Number(totals.totaldonors ?? 0),
        verifiedDonors: Number(totals.verifieddonors ?? 0),
        availableDonors: Number(totals.availabledonors ?? 0),
        totalRequests: Number(totals.totalrequests ?? 0),
        activeRequests: Number(totals.activerequests ?? 0),
        emergencyRequests: Number(totals.emergencyrequests ?? 0),
        completedRequests: Number(totals.completedrequests ?? 0),
        verifiedDonations: Number(totals.verifieddonations ?? 0),
        organizations: Number(totals.organizations ?? 0),
        upcomingCamps: Number(totals.upcomingcamps ?? 0),
      },
      bloodGroupDistribution: byGroup.map((g) => ({ bloodGroup: g.bloodgroup, count: Number(g.c) })),
      myRequests,
      myResponses,
      upcomingCamps,
      recentRequests,
    };
  }

  /** Insert an OUT bind and return the generated id. */
  async insertId(conn: oracledb.Connection, sql: string, binds: Record<string, unknown>, outName = 'newId'): Promise<number> {
    const r = await conn.execute(sql, {
      ...binds,
      [outName]: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });
    const v = (r.outBinds as Record<string, unknown>)[outName];
    return Array.isArray(v) ? Number(v[0]) : Number(v);
  }
}
