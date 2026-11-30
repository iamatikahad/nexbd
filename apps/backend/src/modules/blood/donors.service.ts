import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { BloodService } from './blood.service';
import { DonorAvailabilityDto, DonorPrivacyDto, DonorSearchQuery, UpsertDonorDto } from './blood.dto';

const AVAILABILITY_MAP: Record<string, number> = {
  AVAILABLE: 1,
  TEMPORARILY_UNAVAILABLE: 0,
  RECOVERY_PERIOD: 0,
  NOT_ACCEPTING_REQUESTS: 0,
  INACTIVE: 0,
};

@Injectable()
export class DonorsService {
  constructor(
    private readonly oracle: OracleService,
    private readonly blood: BloodService,
  ) {}

  private async donorIdFor(me: AuthUser): Promise<number | null> {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM blood_donors WHERE user_id = :u`, { u: me.id });
    return rows[0]?.id ?? null;
  }

  /** Register or update the current user's donor profile. */
  async upsert(me: AuthUser, dto: UpsertDonorDto) {
    const avail = AVAILABILITY_MAP[dto.availability ?? 'AVAILABLE'] ?? 1;
    const lastDonated = dto.lastDonatedAt ? new Date(dto.lastDonatedAt) : null;
    const existing = await this.blood.myDonor(me);

    if (existing) {
      const id = (existing as { id: number }).id;
      await this.oracle.execute(
        `UPDATE blood_donors SET
           blood_group = :bg, full_name = NVL(:fn, full_name), phone = NVL(:ph, phone),
           email = NVL(:em, email), division = NVL(:div, division),
           district_id = NVL(:did, district_id), upazila_id = NVL(:uid2, upazila_id),
           union_name = NVL(:un, union_name), area = NVL(:ar, area),
           lat = NVL(:lat, lat), lng = NVL(:lng, lng),
           last_donated_at = NVL(:ld, last_donated_at),
           emergency_contact_name = NVL(:ecn, emergency_contact_name),
           emergency_contact_phone = NVL(:ecp, emergency_contact_phone),
           org_id = NVL(:org, org_id), notes = NVL(:notes, notes),
           availability = NVL(:avail, availability),
           available = CASE WHEN :avail IS NULL THEN available ELSE :avFlag END,
           consent_given_at = CASE WHEN :consent = 1 AND consent_given_at IS NULL THEN SYSTIMESTAMP ELSE consent_given_at END,
           updated_at = SYSTIMESTAMP
         WHERE id = :id`,
        {
          bg: dto.bloodGroup, fn: dto.fullName ?? null, ph: dto.phone ?? null,
          em: dto.email ?? null, div: dto.division ?? null, did: dto.districtId ?? null,
          uid2: dto.upazilaId ?? null, un: dto.unionName ?? null, ar: dto.area ?? null,
          lat: dto.lat ?? null, lng: dto.lng ?? null, ld: lastDonated,
          ecn: dto.emergencyContactName ?? null, ecp: dto.emergencyContactPhone ?? null,
          org: dto.orgId ?? null, notes: dto.notes ?? null,
          avail: dto.availability ?? null, avFlag: AVAILABILITY_MAP[dto.availability ?? 'AVAILABLE'] ?? 1,
          consent: dto.consentGiven ? 1 : 0, id,
        });
      await this.blood.audit(me.id, 'donor.profile_update', 'blood_donors', id);
      return this.blood.myDonor(me);
    }

    const id = await this.oracle.transaction(async (conn) => {
      const newId = await this.blood.insertId(conn,
        `INSERT INTO blood_donors (id, user_id, blood_group, district_id, upazila_id,
           last_donated_at, available, created_at, full_name, phone, email, division,
           union_name, area, lat, lng, emergency_contact_name, emergency_contact_phone,
           org_id, notes, availability, status, consent_given_at, consent_version)
         VALUES (blood_donors_seq.NEXTVAL, :u, :bg, :did, :uid2, :ld, :av, SYSTIMESTAMP,
           :fn, :ph, :em, :div, :un, :ar, :lat, :lng, :ecn, :ecp, :org, :notes, :avail,
           'PENDING', CASE WHEN :consent = 1 THEN SYSTIMESTAMP ELSE NULL END, 'v1')
         RETURNING id INTO :newId`,
        {
          u: me.id, bg: dto.bloodGroup, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          ld: lastDonated, av: avail, fn: dto.fullName ?? null, ph: dto.phone ?? null,
          em: dto.email ?? null, div: dto.division ?? null, un: dto.unionName ?? null,
          ar: dto.area ?? null, lat: dto.lat ?? null, lng: dto.lng ?? null,
          ecn: dto.emergencyContactName ?? null, ecp: dto.emergencyContactPhone ?? null,
          org: dto.orgId ?? null, notes: dto.notes ?? null, avail: dto.availability ?? 'AVAILABLE',
          consent: dto.consentGiven ? 1 : 0,
        });
      await conn.execute(
        `INSERT INTO blood_donor_privacy (donor_id) VALUES (:d)`, { d: newId });
      return newId;
    });
    await this.blood.audit(me.id, 'donor.register', 'blood_donors', id);
    return this.blood.myDonor(me);
  }

  async setAvailability(me: AuthUser, dto: DonorAvailabilityDto) {
    const donor = await this.requireDonor(me);
    const flag = AVAILABILITY_MAP[dto.availability];
    if (flag === undefined) throw new BadRequestException('Invalid availability');
    await this.oracle.execute(
      `UPDATE blood_donors SET availability = :a, available = :f, updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { a: dto.availability, f: flag, id: donor.id });
    await this.blood.audit(me.id, 'donor.availability', 'blood_donors', donor.id, dto.availability);
    return { availability: dto.availability };
  }

  async setPrivacy(me: AuthUser, dto: DonorPrivacyDto) {
    const donor = await this.requireDonor(me);
    const map: [keyof DonorPrivacyDto, string][] = [
      ['showProfile', 'show_profile'], ['showPhone', 'show_phone'], ['showEmail', 'show_email'],
      ['showLocation', 'show_location'], ['acceptEmergencyAlerts', 'accept_emergency_alerts'],
      ['showHistory', 'show_history'], ['showOrg', 'show_org'],
    ];
    const sets: string[] = [];
    const binds: Record<string, unknown> = { d: donor.id };
    for (const [k, col] of map) {
      const v = dto[k];
      if (v !== undefined) { sets.push(`${col} = :p_${col}`); binds[`p_${col}`] = v ? 1 : 0; }
    }
    if (sets.length === 0) return this.privacyOf(donor.id);
    await this.oracle.execute(
      `MERGE INTO blood_donor_privacy p USING (SELECT :d AS donor_id FROM dual) s ON (p.donor_id = s.donor_id)
       WHEN MATCHED THEN UPDATE SET ${sets.join(', ')}, updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (donor_id, ${map.filter(([k]) => dto[k] !== undefined).map(([, c]) => c).join(', ')}, updated_at)
            VALUES (:d, ${map.filter(([k]) => dto[k] !== undefined).map(([, c]) => `:p_${c}`).join(', ')}, SYSTIMESTAMP)`,
      binds);
    return this.privacyOf(donor.id);
  }

  private async privacyOf(donorId: number) {
    const rows = await this.oracle.query(
      `SELECT * FROM blood_donor_privacy WHERE donor_id = :d`, { d: donorId });
    return rows[0] ?? null;
  }

  async deactivate(me: AuthUser, deactivate: boolean) {
    const donor = await this.requireDonor(me);
    await this.oracle.execute(
      `UPDATE blood_donors SET
         deactivated_at = CASE WHEN :off = 1 THEN SYSTIMESTAMP ELSE NULL END,
         availability = :avail,
         available = :avFlag,
         status = :st,
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        off: deactivate ? 1 : 0, id: donor.id,
        avail: deactivate ? 'INACTIVE' : 'AVAILABLE',
        avFlag: deactivate ? 0 : 1,
        st: deactivate ? donor.status : 'PENDING',
      });
    await this.blood.audit(me.id, deactivate ? 'donor.deactivate' : 'donor.reactivate', 'blood_donors', donor.id);
    return { deactivated: deactivate };
  }

  private async requireDonor(me: AuthUser) {
    const donor = await this.blood.myDonor(me);
    if (!donor) throw new NotFoundException('Donor profile not found');
    return donor as { id: number } & Record<string, unknown>;
  }

  /** Privacy-aware donor search. Auth required; contact fields only when consented. */
  async search(q: DonorSearchQuery) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(50, Math.max(1, q.limit ?? 20));
    const offset = (page - 1) * limit;
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT d.id, d.blood_group AS bloodGroup, d.availability, d.status,
              d.last_donated_at AS lastDonatedAt, d.district_id AS districtId,
              d.upazila_id AS upazilaId, d.division, d.org_id AS orgId,
              d.lat, d.lng,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              u.display_name AS displayName, u.avatar_url AS avatarUrl,
              o.name AS orgName,
              NVL((SELECT COUNT(*) FROM blood_donation_records dr
                   WHERE dr.donor_id = d.id AND dr.status = 'VERIFIED'), 0) AS donationCount,
              p.show_phone AS showPhone, p.show_email AS showEmail,
              p.show_location AS showLocation, p.show_profile AS showProfile,
              p.accept_emergency_alerts AS acceptAlerts
       FROM blood_donors d
       JOIN users u ON u.id = d.user_id AND u.deleted_at IS NULL
       LEFT JOIN districts dist ON dist.id = d.district_id
       LEFT JOIN upazilas up ON up.id = d.upazila_id
       LEFT JOIN blood_organizations o ON o.id = d.org_id
       LEFT JOIN blood_donor_privacy p ON p.donor_id = d.id
       WHERE d.deactivated_at IS NULL
         AND (:bg IS NULL OR d.blood_group = :bg)
         AND (:did IS NULL OR d.district_id = :did)
         AND (:uid2 IS NULL OR d.upazila_id = :uid2)
         AND (:div IS NULL OR d.division = :div)
         AND (:avail IS NULL OR d.availability = :avail)
         AND (:st IS NULL OR d.status = :st)
         AND (:org IS NULL OR d.org_id = :org)
         AND (:lat IS NULL OR d.lat IS NULL OR :lng IS NULL OR d.lng IS NULL
              OR SQRT(POWER(d.lat - :lat, 2) + POWER(d.lng - :lng, 2)) * 111 <= :radius)
       ORDER BY CASE WHEN d.availability = 'AVAILABLE' AND d.status = 'VERIFIED' THEN 0 ELSE 1 END,
                d.last_donated_at DESC NULLS LAST
       OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`,
      {
        bg: q.bloodGroup ?? null, did: q.districtId ?? null, uid2: q.upazilaId ?? null,
        div: q.division ?? null, avail: q.availability ?? null, st: q.status ?? null,
        org: q.orgId ?? null,
        lat: q.lat ?? null, lng: q.lng ?? null, radius: q.radiusKm ?? 50,
        off: offset, lim: limit,
      });

    const [total] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_donors d
       WHERE d.deactivated_at IS NULL
         AND (:bg IS NULL OR d.blood_group = :bg)
         AND (:did IS NULL OR d.district_id = :did)
         AND (:uid2 IS NULL OR d.upazila_id = :uid2)
         AND (:div IS NULL OR d.division = :div)
         AND (:avail IS NULL OR d.availability = :avail)
         AND (:st IS NULL OR d.status = :st)
         AND (:org IS NULL OR d.org_id = :org)`,
      {
        bg: q.bloodGroup ?? null, did: q.districtId ?? null, uid2: q.upazilaId ?? null,
        div: q.division ?? null, avail: q.availability ?? null, st: q.status ?? null,
        org: q.orgId ?? null,
      });

    return {
      items: rows.map((r) => this.publicDonor(r)),
      page, limit, total: Number(total?.c ?? 0),
    };
  }

  /** Strip private fields unless the donor's privacy row allows them. */
  private publicDonor(r: Record<string, unknown>) {
    const showProfile = r.showprofile !== 0;
    const showPhone = r.showphone === 1;
    const showEmail = r.showemail === 1;
    const showLocation = r.showlocation !== 0;
    const name = showProfile ? r.displayname : 'Blood donor';
    return {
      id: r.id,
      name,
      avatarUrl: showProfile ? r.avatarurl : null,
      bloodGroup: r.bloodgroup,
      availability: r.availability,
      status: r.status,
      districtName: showLocation ? r.districtname : null,
      upazilaName: showLocation ? r.upazilaname : null,
      division: showLocation ? r.division : null,
      orgName: r.orgname ?? null,
      donationCount: Number(r.donationcount ?? 0),
      lastDonatedAt: r.lastdonatedat ?? null,
      lat: showLocation ? r.lat : null,
      lng: showLocation ? r.lng : null,
      // contact info is NEVER returned in list/search — reveal happens via
      // the authorized contact endpoint on an active request/response.
      canContact: r.acceptalerts === 1,
    };
  }

  async detail(me: AuthUser, id: number) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT d.id, d.blood_group AS bloodGroup, d.availability, d.status,
              d.last_donated_at AS lastDonatedAt, d.district_id AS districtId,
              d.upazila_id AS upazilaId, d.org_id AS orgId,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              u.display_name AS displayName, u.avatar_url AS avatarUrl,
              o.name AS orgName,
              NVL((SELECT COUNT(*) FROM blood_donation_records dr
                   WHERE dr.donor_id = d.id AND dr.status = 'VERIFIED'), 0) AS donationCount,
              p.*
       FROM blood_donors d
       JOIN users u ON u.id = d.user_id AND u.deleted_at IS NULL
       LEFT JOIN districts dist ON dist.id = d.district_id
       LEFT JOIN upazilas up ON up.id = d.upazila_id
       LEFT JOIN blood_organizations o ON o.id = d.org_id
       LEFT JOIN blood_donor_privacy p ON p.donor_id = d.id
       WHERE d.id = :id AND d.deactivated_at IS NULL`,
      { id });
    const r = rows[0];
    if (!r) throw new NotFoundException('Donor not found');
    const isSelf = me.id === (await this.donorUserId(id));
    const base = this.publicDonor(r);
    if (isSelf) {
      const full = await this.blood.myDonor(me);
      return { ...full, isSelf: true };
    }
    const priv = r as Record<string, unknown>;
    return {
      ...base,
      phone: priv.show_phone === 1 ? priv.phone : undefined,
      email: priv.show_email === 1 ? priv.email : undefined,
      emergencyContactName: undefined,
      isSelf: false,
    };
  }

  private async donorUserId(donorId: number): Promise<number | null> {
    const rows = await this.oracle.query<{ userid: number }>(
      `SELECT user_id AS userId FROM blood_donors WHERE id = :id`, { id: donorId });
    return rows[0]?.userid ?? null;
  }

  /** Donation history for a donor (self, org admin, or admin). */
  async history(me: AuthUser, donorId?: number) {
    let target = donorId;
    if (!target) {
      const self = await this.donorIdFor(me);
      if (!self) throw new NotFoundException('Donor profile not found');
      target = self;
    }
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const self = await this.donorIdFor(me);
    if (!isAdmin && self !== target) {
      // org admins may view member history
      const orgAdmin = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM blood_org_members om
         JOIN blood_donors d ON d.org_id = om.org_id
         WHERE d.id = :d AND om.user_id = :u AND om.role = 'ADMIN' AND om.status = 'APPROVED'`,
        { d: target, u: me.id });
      if (!Number(orgAdmin[0]?.c)) throw new ForbiddenException('Not authorized');
    }
    return this.oracle.query(
      `SELECT dr.id, dr.blood_group AS bloodGroup, dr.donated_at AS donatedAt,
              dr.hospital_name AS hospitalName, dr.donation_center AS donationCenter,
              dr.component, dr.status, dr.verified_at AS verifiedAt,
              dr.verification_notes AS verificationNotes, dr.notes, dr.created_at AS createdAt,
              r.patient_name AS patientName, r.id AS requestId
       FROM blood_donation_records dr
       LEFT JOIN blood_requests r ON r.id = dr.request_id
       WHERE dr.donor_id = :d ORDER BY dr.donated_at DESC NULLS LAST, dr.id DESC`,
      { d: target });
  }

  /** Verified donor card payload + QR verification code. */
  async card(me: AuthUser) {
    const donor = await this.blood.myDonor(me);
    if (!donor) throw new NotFoundException('Donor profile not found');
    const d = donor as Record<string, unknown>;
    const [count] = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM blood_donation_records WHERE donor_id = :d AND status = 'VERIFIED'`,
      { d: d.id });
    const code = `BD-${d.id}-${String(d.userid ?? '')}`;
    return {
      donorId: d.id,
      name: d.displayname ?? d.fullname,
      bloodGroup: d.bloodgroup,
      avatarUrl: d.avatarurl,
      status: d.status,
      verifiedDonationCount: Number(count?.c ?? 0),
      districtName: d.districtname,
      upazilaName: d.upazilaname,
      verifyCode: code,
    };
  }

  /** Public QR verification — exposes ONLY name initial, group, status, count. */
  async verifyCard(code: string) {
    const m = /^BD-(\d+)-/.exec(code ?? '');
    if (!m) throw new NotFoundException('Invalid code');
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT d.id, d.blood_group AS bloodGroup, d.status, d.verified_at AS verifiedAt,
              u.display_name AS displayName,
              (SELECT COUNT(*) FROM blood_donation_records dr
               WHERE dr.donor_id = d.id AND dr.status = 'VERIFIED') AS donationCount
       FROM blood_donors d JOIN users u ON u.id = d.user_id
       WHERE d.id = :id AND d.deactivated_at IS NULL`,
      { id: Number(m[1]) });
    const r = rows[0];
    if (!r) throw new NotFoundException('Donor not found');
    const name = String(r.displayname ?? 'Donor');
    return {
      valid: true,
      donorId: r.id,
      name: `${name.charAt(0)}***${name.split(' ').slice(1).join(' ') || ''}`.trim(),
      bloodGroup: r.bloodgroup,
      status: r.status,
      verified: !!r.verifiedat,
      verifiedDonationCount: Number(r.donationcount ?? 0),
    };
  }

  /** Rule-based recommendation scorer for a blood group + optional location. */
  async recommend(me: AuthUser, q: { bloodGroup: string; districtId?: number; upazilaId?: number; lat?: number; lng?: number; limit?: number }) {
    const groups = compatibleDonorsForSafe(q.bloodGroup);
    const groupsSql = groups.map((g) => `'${g}'`).join(',');
    const binds: Record<string, unknown> = {
      did: q.districtId ?? null, uid2: q.upazilaId ?? null,
    };
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT d.id, d.blood_group AS bloodGroup, d.availability, d.status,
              d.last_donated_at AS lastDonatedAt, d.district_id AS districtId,
              d.upazila_id AS upazilaId, d.lat, d.lng,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              u.display_name AS displayName, u.avatar_url AS avatarUrl,
              NVL((SELECT COUNT(*) FROM blood_donation_records dr
                   WHERE dr.donor_id = d.id AND dr.status = 'VERIFIED'), 0) AS donationCount,
              NVL((SELECT COUNT(*) FROM blood_request_donors rd
                   WHERE rd.donor_id = d.id AND rd.response = 'ACCEPTED'), 0) AS acceptedCount,
              p.accept_emergency_alerts AS acceptAlerts
       FROM blood_donors d
       JOIN users u ON u.id = d.user_id AND u.deleted_at IS NULL
       LEFT JOIN districts dist ON dist.id = d.district_id
       LEFT JOIN upazilas up ON up.id = d.upazila_id
       LEFT JOIN blood_donor_privacy p ON p.donor_id = d.id
       WHERE d.deactivated_at IS NULL
         AND d.blood_group IN (${groupsSql})
         AND d.status = 'VERIFIED'
         AND d.availability = 'AVAILABLE'
         AND (p.accept_emergency_alerts IS NULL OR p.accept_emergency_alerts = 1)
         AND (:did IS NULL OR d.district_id = :did OR d.upazila_id = :uid2)
       ORDER BY d.last_donated_at ASC NULLS FIRST
       FETCH FIRST 100 ROWS ONLY`,
      binds);

    const scored = rows.map((r) => {
      let score = 0;
      const reasons: string[] = [];
      // exact group match preferred over compatible
      if (r.bloodgroup === q.bloodGroup) { score += 40; reasons.push('Exact blood group match'); }
      else { score += 25; reasons.push('Compatible blood group'); }
      if (r.status === 'VERIFIED') { score += 20; reasons.push('Verified donor'); }
      const donations = Number(r.donationcount ?? 0);
      if (donations >= 3) { score += 10; reasons.push('Experienced donor'); }
      else if (donations >= 1) { score += 5; reasons.push('Has donation history'); }
      const accepted = Number(r.acceptedcount ?? 0);
      if (accepted >= 2) { score += 10; reasons.push('Responsive to requests'); }
      // recency: donors who haven't donated in >120 days rank higher
      const last = r.lastdonatedat ? new Date(String(r.lastdonatedat)).getTime() : 0;
      const days = last ? (Date.now() - last) / 86400000 : 9999;
      if (days > 180) { score += 15; reasons.push('Eligible donation interval'); }
      else if (days > 90) { score += 8; reasons.push('Approaching donation interval'); }
      // distance
      if (q.lat != null && q.lng != null && r.lat != null && r.lng != null) {
        const dist = Math.sqrt(Math.pow(Number(r.lat) - q.lat, 2) + Math.pow(Number(r.lng) - q.lng, 2)) * 111;
        score += Math.max(0, 15 - dist);
        reasons.push(`~${Math.round(dist)} km away`);
      }
      return { ...this.publicDonor(r), score, reasons };
    }).sort((a, b) => b.score - a.score).slice(0, Math.min(20, q.limit ?? 10));

    return { bloodGroup: q.bloodGroup, compatibleGroups: groups, items: scored };
  }
}

function compatibleDonorsForSafe(group: string): string[] {
  const map: Record<string, string[]> = {
    'O-': ['O-'], 'O+': ['O-', 'O+'], 'A-': ['O-', 'A-'], 'A+': ['O-', 'O+', 'A-', 'A+'],
    'B-': ['O-', 'B-'], 'B+': ['O-', 'O+', 'B-', 'B+'],
    'AB-': ['O-', 'A-', 'B-', 'AB-'],
    'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  };
  return map[group] ?? [group];
}
