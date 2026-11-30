import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const BOOKING_TYPES = ['BUS', 'TRAIN', 'FLIGHT', 'HOTEL', 'TOUR', 'PARCEL'];

@Injectable()
export class TravelService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- hotels directory ----------
  async listHotels(q?: { districtId?: number; minPrice?: number; maxPrice?: number; search?: string }) {
    const clauses = [`h.status = 'ACTIVE'`];
    const binds: Record<string, unknown> = {};
    if (q?.districtId) { clauses.push(`h.district_id = :did`); binds.did = q.districtId; }
    if (q?.minPrice != null) { clauses.push(`h.price_per_night_bdt >= :minp`); binds.minp = q.minPrice; }
    if (q?.maxPrice != null) { clauses.push(`h.price_per_night_bdt <= :maxp`); binds.maxp = q.maxPrice; }
    if (q?.search) { clauses.push(`UPPER(h.name) LIKE UPPER('%' || :s || '%')`); binds.s = q.search; }
    return this.oracle.query(
      `SELECT h.id, h.name, h.address, h.district_id AS districtId, h.upazila_id AS upazilaId,
              h.star_rating AS starRating, h.price_per_night_bdt AS pricePerNightBdt, h.phone,
              h.amenities, h.is_verified AS isVerified,
              dist.name_en AS districtName, up.name_en AS upazilaName
       FROM hotels h
       LEFT JOIN districts dist ON dist.id = h.district_id
       LEFT JOIN upazilas up ON up.id = h.upazila_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY h.is_verified DESC, h.star_rating DESC NULLS LAST, h.price_per_night_bdt
       FETCH FIRST 100 ROWS ONLY`,
      binds);
  }

  async getHotel(id: number) {
    const rows = await this.oracle.query(
      `SELECT h.*, dist.name_en AS districtName, dist.division AS division,
              up.name_en AS upazilaName
       FROM hotels h
       LEFT JOIN districts dist ON dist.id = h.district_id
       LEFT JOIN upazilas up ON up.id = h.upazila_id
       WHERE h.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Hotel not found');
    return rows[0];
  }

  async upsertHotel(me: AuthUser, id: number | null, dto: {
    name?: string; address?: string; districtId?: number; upazilaId?: number;
    starRating?: number; pricePerNightBdt?: number; phone?: string;
    amenities?: string; isVerified?: boolean;
  }) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const fields = {
      name: dto.name ?? null, address: dto.address ?? null,
      district_id: dto.districtId ?? null, upazila_id: dto.upazilaId ?? null,
      star_rating: dto.starRating ?? null, price_per_night_bdt: dto.pricePerNightBdt ?? null,
      phone: dto.phone ?? null, amenities: dto.amenities ?? null,
      is_verified: dto.isVerified === undefined ? null : (dto.isVerified ? 1 : 0),
    };
    if (id == null) {
      if (!fields.name) throw new BadRequestException('name required');
      const newId = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO hotels (id, name, address, district_id, upazila_id, star_rating,
             price_per_night_bdt, phone, amenities, is_verified, status, created_at)
           VALUES (hotels_seq.NEXTVAL, :name, :address, :district_id, :upazila_id, :star_rating,
             :price_per_night_bdt, :phone, :amenities, NVL(:is_verified, 0), 'ACTIVE', SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { ...fields, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        );
        return r.outBinds.newId as number;
      });
      return { id: newId };
    }
    const sets: string[] = [];
    const binds: Record<string, unknown> = { id };
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined && v !== null) { sets.push(`${k} = :${k}`); binds[k] = v; }
    }
    if (!sets.length) return { id, updated: false };
    await this.oracle.execute(`UPDATE hotels SET ${sets.join(', ')} WHERE id = :id`, binds);
    return { id, updated: true };
  }

  // ---------- travel bookings (request-based; ticketing providers BLOCKED) ----------
  async createBookingRequest(me: AuthUser, dto: {
    bookingType: string; providerName?: string; departureAt?: string;
    details?: unknown; amountBdt?: number;
  }) {
    if (!BOOKING_TYPES.includes(dto.bookingType)) throw new BadRequestException('Invalid bookingType');
    const dep = dto.departureAt ? new Date(dto.departureAt) : null;
    if (dep && Number.isNaN(dep.getTime())) throw new BadRequestException('Invalid departureAt');
    const details = dto.details == null ? null : (typeof dto.details === 'string' ? dto.details : JSON.stringify(dto.details));
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO travel_bookings (id, user_id, booking_type, provider_name, departure_at,
           details, amount_bdt, status, created_at)
         VALUES (travel_bookings_seq.NEXTVAL, :u, :bt, :pn, :dep, :det, :amt, 'REQUESTED', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, bt: dto.bookingType, pn: dto.providerName ?? null, dep,
          det: details, amt: dto.amountBdt ?? 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return {
      id, status: 'REQUESTED',
      note: 'This records a booking request. Live ticketing/hotel inventory requires provider integrations that are not yet configured — no reservation is confirmed until a provider confirms it.',
    };
  }

  async myBookings(me: AuthUser, type?: string) {
    const validType = type && BOOKING_TYPES.includes(type) ? type : null;
    const base = `SELECT id, booking_type AS bookingType, provider_name AS providerName,
              reference_no AS referenceNo, departure_at AS departureAt, details,
              amount_bdt AS amountBdt, status, created_at AS createdAt, updated_at AS updatedAt
       FROM travel_bookings WHERE user_id = :u`;
    return validType
      ? this.oracle.query(`${base} AND booking_type = :bt ORDER BY created_at DESC FETCH FIRST 100 ROWS ONLY`,
          { u: me.id, bt: validType })
      : this.oracle.query(`${base} ORDER BY created_at DESC FETCH FIRST 100 ROWS ONLY`, { u: me.id });
  }

  async cancelBooking(me: AuthUser, id: number) {
    const rows = await this.oracle.query<{ user_id: number; status: string }>(
      `SELECT user_id, status FROM travel_bookings WHERE id = :id`, { id });
    const b = rows[0];
    if (!b) throw new NotFoundException('Booking not found');
    if (b.user_id !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your booking');
    if (!['REQUESTED', 'CONFIRMED'].includes(b.status)) {
      throw new BadRequestException('Booking cannot be cancelled in its current status');
    }
    await this.oracle.execute(
      `UPDATE travel_bookings SET status = 'CANCELLED', updated_at = SYSTIMESTAMP WHERE id = :id`,
      { id });
    return { id, status: 'CANCELLED' };
  }
}
