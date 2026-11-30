import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

@Injectable()
export class EmergencyService {
  constructor(private readonly oracle: OracleService) {}

  // ---------- personal emergency contacts ----------
  async myContacts(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, name, phone, relation, is_primary AS isPrimary, created_at AS createdAt
       FROM emergency_contacts WHERE user_id = :u ORDER BY is_primary DESC, created_at`,
      { u: me.id });
  }

  async addContact(me: AuthUser, dto: { name: string; phone: string; relation?: string; isPrimary?: boolean }) {
    if (!dto.name?.trim() || !dto.phone?.trim()) throw new BadRequestException('name and phone required');
    if (dto.phone.replace(/\D/g, '').length < 6) throw new BadRequestException('Invalid phone');
    const id = await this.oracle.transaction(async (conn) => {
      if (dto.isPrimary) {
        await conn.execute(
          `UPDATE emergency_contacts SET is_primary = 0 WHERE user_id = :u`, { u: me.id });
      }
      const r = await conn.execute(
        `INSERT INTO emergency_contacts (id, user_id, name, phone, relation, is_primary, created_at)
         VALUES (emergency_contacts_seq.NEXTVAL, :u, :n, :p, :r, :prim, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, n: dto.name.trim().slice(0, 200), p: dto.phone.trim().slice(0, 30),
          r: dto.relation ?? null, prim: dto.isPrimary ? 1 : 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async deleteContact(me: AuthUser, id: number) {
    const n = await this.oracle.execute(
      `DELETE FROM emergency_contacts WHERE id = :id AND user_id = :u`, { id, u: me.id });
    if (!n) throw new NotFoundException('Contact not found');
    return { deleted: true };
  }

  // ---------- blood donors (privacy: only users who opted in with available=1,
  //     and only minimal public fields are exposed — no phone/address) ----------
  async findDonors(q?: { bloodGroup?: string; districtId?: number; upazilaId?: number }) {
    if (q?.bloodGroup && !BLOOD_GROUPS.includes(q.bloodGroup)) {
      throw new BadRequestException('Invalid blood group');
    }
    return this.oracle.query(
      `SELECT b.id, b.blood_group AS bloodGroup, b.district_id AS districtId, b.upazila_id AS upazilaId,
              b.last_donated_at AS lastDonatedAt,
              dist.name_en AS districtName, up.name_en AS upazilaName,
              u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM blood_donors b
       JOIN users u ON u.id = b.user_id AND u.deleted_at IS NULL
       LEFT JOIN districts dist ON dist.id = b.district_id
       LEFT JOIN upazilas up ON up.id = b.upazila_id
       WHERE b.available = 1
         AND (:bg IS NULL OR b.blood_group = :bg)
         AND (:did IS NULL OR b.district_id = :did)
         AND (:uid2 IS NULL OR b.upazila_id = :uid2)
       ORDER BY b.last_donated_at DESC NULLS LAST FETCH FIRST 100 ROWS ONLY`,
      { bg: q?.bloodGroup ?? null, did: q?.districtId ?? null, uid2: q?.upazilaId ?? null });
  }

  async myDonorProfile(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT id, blood_group AS bloodGroup, district_id AS districtId, upazila_id AS upazilaId,
              last_donated_at AS lastDonatedAt, available
       FROM blood_donors WHERE user_id = :u`,
      { u: me.id });
    return rows[0] ?? null;
  }

  async upsertDonorProfile(me: AuthUser, dto: {
    bloodGroup: string; districtId?: number; upazilaId?: number;
    lastDonatedAt?: string; available?: boolean;
  }) {
    if (!BLOOD_GROUPS.includes(dto.bloodGroup)) throw new BadRequestException('Invalid blood group');
    const existing = await this.myDonorProfile(me);
    const lastDonated = dto.lastDonatedAt ? new Date(dto.lastDonatedAt) : null;
    if (existing) {
      await this.oracle.execute(
        `UPDATE blood_donors SET blood_group = :bg, district_id = :did, upazila_id = :uid2,
           last_donated_at = NVL(:ld, last_donated_at), available = :av, updated_at = SYSTIMESTAMP
         WHERE id = :id`,
        {
          bg: dto.bloodGroup, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          ld: lastDonated, av: dto.available === false ? 0 : 1,
          id: (existing as { id: number }).id,
        });
      return { id: (existing as { id: number }).id, updated: true };
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO blood_donors (id, user_id, blood_group, district_id, upazila_id,
           last_donated_at, available, created_at)
         VALUES (blood_donors_seq.NEXTVAL, :u, :bg, :did, :uid2, :ld, :av, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, bg: dto.bloodGroup, did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          ld: lastDonated, av: dto.available === false ? 0 : 1,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  // ---------- nearby hospitals (uses healthcare directory; emergency flag) ----------
  async nearbyHospitals(districtId?: number) {
    return this.oracle.query(
      `SELECT h.id, h.name, h.hospital_type AS hospitalType, h.address, h.phone,
              h.district_id AS districtId, h.upazila_id AS upazilaId,
              h.has_emergency AS hasEmergency, h.lat, h.lng,
              dist.name_en AS districtName, up.name_en AS upazilaName
       FROM hospitals h
       LEFT JOIN districts dist ON dist.id = h.district_id
       LEFT JOIN upazilas up ON up.id = h.upazila_id
       WHERE h.status = 'ACTIVE' AND h.has_emergency = 1
         AND (:did IS NULL OR h.district_id = :did)
       ORDER BY h.is_verified DESC, h.name FETCH FIRST 50 ROWS ONLY`,
      { did: districtId ?? null });
  }
}
