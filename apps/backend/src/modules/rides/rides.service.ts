import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const BASE_FARE = 50; // ৳
const PER_KM = 18;   // ৳
const PER_MIN = 2;   // ৳ (estimated)

/** Fare multipliers per vehicle type (BD market approximation). */
const VEHICLE_MULTIPLIER: Record<string, number> = {
  BIKE: 1.0, CNG: 1.15, CAR: 1.45, TAXI: 1.6, AUTO: 1.1,
};
const VEHICLE_TYPES = Object.keys(VEHICLE_MULTIPLIER);

@Injectable()
export class RidesService {
  constructor(private readonly oracle: OracleService) {}

  estimateFare(pickupLat: number, pickupLng: number, dropLat: number, dropLng: number, vehicleType = 'BIKE') {
    const km = haversineKm(pickupLat, pickupLng, dropLat, dropLng);
    // assume ~25 km/h average in BD city traffic
    const minutes = (km / 25) * 60;
    const mult = VEHICLE_MULTIPLIER[vehicleType?.toUpperCase()] ?? 1;
    const fare = Math.round((BASE_FARE + km * PER_KM + minutes * PER_MIN) * mult * 100) / 100;
    return { distanceKm: Math.round(km * 100) / 100, estimatedMinutes: Math.round(minutes), estimatedFareBdt: fare, vehicleType: vehicleType?.toUpperCase() ?? 'BIKE' };
  }

  async requestRide(
    me: AuthUser,
    dto: {
      pickupAddress: string; dropAddress: string;
      pickupLat: number; pickupLng: number; dropLat: number; dropLng: number;
      vehicleType?: string;
    },
  ) {
    const vtype = (dto.vehicleType ?? 'BIKE').toUpperCase();
    if (!VEHICLE_TYPES.includes(vtype)) throw new BadRequestException(`vehicleType must be one of ${VEHICLE_TYPES.join(', ')}`);
    const est = this.estimateFare(dto.pickupLat, dto.pickupLng, dto.dropLat, dto.dropLng, vtype);
    const rideNumber = `RIDE-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO rides (id, ride_number, rider_id, status, pickup_address, drop_address,
           pickup_lat, pickup_lng, drop_lat, drop_lng, distance_km, estimated_fare_bdt, vehicle_type,
           requested_at, created_at, updated_at)
         VALUES (rides_seq.NEXTVAL, :num, :rider, 'REQUESTED', :pa, :da,
           :plat, :plng, :dlat, :dlng, :km, :fare, :vtype, SYSTIMESTAMP, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          num: rideNumber, rider: me.id, pa: dto.pickupAddress, da: dto.dropAddress,
          plat: dto.pickupLat, plng: dto.pickupLng, dlat: dto.dropLat, dlng: dto.dropLng,
          km: est.distanceKm, fare: est.estimatedFareBdt, vtype,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, rideNumber, ...est, status: 'REQUESTED' };
  }

  async myRides(me: AuthUser) {
    return this.oracle.query(
      `SELECT r.*, d.user_id AS driver_user_id, d.current_lat AS driver_lat, d.current_lng AS driver_lng,
              d.last_location_at AS driver_location_at,
              u.display_name AS driver_name, u.phone AS driver_phone
       FROM rides r
       LEFT JOIN drivers d ON d.id = r.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       WHERE r.rider_id = :u ORDER BY r.id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    ).then((rows) => Promise.all(rows.map(async (r) => ({
      ...r,
      my_rating: (await this.oracle.query<{ score: number }>(
        `SELECT score FROM ride_ratings WHERE ride_id = :r AND rater_id = :u`,
        { r: (r as { id: number }).id, u: me.id },
      ))[0]?.score ?? null,
    }))));
  }

  async getRide(id: number, viewer: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT r.*, d.user_id AS driver_user_id, d.current_lat AS driver_lat, d.current_lng AS driver_lng,
              d.last_location_at AS driver_location_at,
              u.display_name AS driver_name, u.phone AS driver_phone,
              ru.display_name AS rider_name
       FROM rides r
       LEFT JOIN drivers d ON d.id = r.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       JOIN users ru ON ru.id = r.rider_id
       WHERE r.id = :id`,
      { id },
    );
    const ride = rows[0] as Record<string, unknown> | undefined;
    if (!ride) throw new NotFoundException('Ride not found');
    const isRider = Number(ride.rider_id) === viewer.id;
    const isDriver = Number(ride.driver_user_id) === viewer.id;
    const isStaff = viewer.roles.includes('ADMIN') || viewer.roles.includes('SUPER_ADMIN');
    if (!isRider && !isDriver && !isStaff) throw new ForbiddenException('Not your ride');
    return ride;
  }

  async cancelRide(me: AuthUser, rideId: number, reason?: string) {
    const ride = await this.getRide(rideId, me);
    if (!['REQUESTED', 'ACCEPTED'].includes(String(ride.status))) {
      throw new BadRequestException('Ride cannot be cancelled in current status');
    }
    await this.oracle.execute(
      `UPDATE rides SET status = 'CANCELLED', cancelled_at = SYSTIMESTAMP,
         cancel_reason = :reason, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { reason: reason ?? null, id: rideId },
    );
    return { status: 'CANCELLED' };
  }

  // ---------- driver side ----------

  async registerDriver(me: AuthUser, dto: Record<string, unknown>) {
    const existing = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM drivers WHERE user_id = :u`,
      { u: me.id },
    );
    if (existing[0]) return existing[0];
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO drivers (id, user_id, vehicle_type, vehicle_model, vehicle_number,
           license_number, status, created_at, updated_at)
         VALUES (drivers_seq.NEXTVAL, :u, :vtype, :vmodel, :vnum, :lic, 'PENDING', SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, vtype: dto.vehicleType, vmodel: dto.vehicleModel ?? null,
          vnum: dto.vehicleNumber, lic: dto.licenseNumber ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async myDriverProfile(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT * FROM drivers WHERE user_id = :u`,
      { u: me.id },
    );
    return rows[0] ?? null;
  }

  async setDriverOnline(me: AuthUser, online: boolean, lat?: number, lng?: number) {
    const d = await this.myDriverProfile(me);
    if (!d) throw new ForbiddenException('Not a registered driver');
    if ((d as { status: string }).status !== 'ACTIVE') {
      throw new ForbiddenException(`Driver account is ${(d as { status: string }).status}`);
    }
    await this.oracle.execute(
      `UPDATE drivers SET is_online = :on, current_lat = NVL(:lat, current_lat),
         current_lng = NVL(:lng, current_lng), last_location_at = SYSTIMESTAMP,
         updated_at = SYSTIMESTAMP WHERE user_id = :u`,
      { on: online ? 1 : 0, lat: lat ?? null, lng: lng ?? null, u: me.id },
    );
    return { online };
  }

  async updateDriverLocation(me: AuthUser, lat: number, lng: number) {
    await this.oracle.execute(
      `UPDATE drivers SET current_lat = :lat, current_lng = :lng, last_location_at = SYSTIMESTAMP,
         updated_at = SYSTIMESTAMP WHERE user_id = :u AND is_online = 1`,
      { lat, lng, u: me.id },
    );
    return { updated: true };
  }

  /** Nearby online active drivers for dispatch */
  async nearbyDrivers(lat: number, lng: number, radiusKm = 10, limit = 20) {
    // bounding box pre-filter then exact haversine in JS
    const rows = await this.oracle.query<{ id: number; user_id: number; current_lat: number; current_lng: number; vehicle_type: string }>(
      `SELECT id, user_id, current_lat, current_lng, vehicle_type FROM drivers
       WHERE is_online = 1 AND status = 'ACTIVE' AND current_lat IS NOT NULL
         AND current_lat BETWEEN :lat - 0.2 AND :lat + 0.2
         AND current_lng BETWEEN :lng - 0.25 AND :lng + 0.25`,
      { lat, lng },
    );
    return (rows as Record<string, any>[])
      .map((d) => ({ ...d, distance_km: Math.round(haversineKm(lat, lng, Number(d.current_lat), Number(d.current_lng)) * 100) / 100 }))
      .filter((d) => d.distance_km <= radiusKm)
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, limit);
  }

  async driverRideRequests(me: AuthUser) {
    const d = await this.myDriverProfile(me);
    if (!d) return [];
    if ((d as { status: string }).status !== 'ACTIVE') return [];
    return this.oracle.query(
      `SELECT r.id, r.ride_number, r.pickup_address, r.drop_address, r.pickup_lat, r.pickup_lng,
              r.drop_lat, r.drop_lng, r.distance_km, r.estimated_fare_bdt, r.requested_at,
              ru.display_name AS rider_name, ru.phone AS rider_phone
       FROM rides r JOIN users ru ON ru.id = r.rider_id
       WHERE r.status = 'REQUESTED' AND r.driver_id IS NULL
       ORDER BY r.id DESC FETCH FIRST 20 ROWS ONLY`,
      {},
    );
  }

  async driverRideHistory(me: AuthUser) {
    const d = await this.myDriverProfile(me);
    if (!d) return [];
    return this.oracle.query(
      `SELECT r.id, r.ride_number, r.status, r.pickup_address, r.drop_address, r.distance_km,
              r.estimated_fare_bdt, r.completed_at, r.created_at,
              ru.display_name AS rider_name, ru.phone AS rider_phone,
              (SELECT COUNT(*) FROM ride_ratings rr WHERE rr.ride_id = r.id AND rr.rater_id = :u) AS my_rating
       FROM rides r JOIN users ru ON ru.id = r.rider_id
       WHERE r.driver_id = :d AND r.status IN ('COMPLETED','CANCELLED')
       ORDER BY r.id DESC FETCH FIRST 30 ROWS ONLY`,
      { d: (d as { id: number }).id, u: me.id },
    );
  }

  async acceptRide(me: AuthUser, rideId: number) {
    const d = await this.myDriverProfile(me);
    if (!d || (d as { status: string }).status !== 'ACTIVE') {
      throw new ForbiddenException('Not an active driver');
    }
    const n = await this.oracle.execute(
      `UPDATE rides SET driver_id = :did, status = 'ACCEPTED', accepted_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP
       WHERE id = :rid AND status = 'REQUESTED' AND driver_id IS NULL`,
      { did: (d as { id: number }).id, rid: rideId },
    );
    if (n === 0) throw new BadRequestException('Ride already taken or not available');
    return this.getRide(rideId, me);
  }

  async updateRideStatus(me: AuthUser, rideId: number, status: string) {
    const ride = await this.getRide(rideId, me);
    const d = await this.myDriverProfile(me);
    const isDriver = d && Number(ride.driver_user_id) === Number((d as { user_id: number }).user_id);
    const isRider = Number(ride.rider_id) === me.id;
    const isStaff = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    if (!isDriver && !isRider && !isStaff) throw new ForbiddenException('Not allowed');

    const flow: Record<string, string[]> = {
      ACCEPTED: ['STARTED', 'CANCELLED'],
      STARTED: ['COMPLETED', 'CANCELLED'],
      REQUESTED: ['CANCELLED'],
    };
    const current = String(ride.status);
    if (!(flow[current] ?? []).includes(status) && !(isRider && status === 'CANCELLED')) {
      throw new BadRequestException(`Cannot transition ${current} -> ${status}`);
    }
    const tsCol = status === 'COMPLETED' ? 'completed_at' : status === 'CANCELLED' ? 'cancelled_at' : status === 'STARTED' ? 'started_at' : null;
    await this.oracle.execute(
      `UPDATE rides SET status = :status, updated_at = SYSTIMESTAMP
       ${tsCol ? `, ${tsCol} = SYSTIMESTAMP` : ''} WHERE id = :id`,
      { status, id: rideId },
    );
    return this.getRide(rideId, me);
  }

  // ---------- ratings ----------
  async rateRide(me: AuthUser, rideId: number, dto: { score: number; comment?: string }) {
    const ride = await this.getRide(rideId, me);
    if (String(ride.status) !== 'COMPLETED') {
      throw new BadRequestException('Only completed rides can be rated');
    }
    if (!dto.score || dto.score < 1 || dto.score > 5) {
      throw new BadRequestException('Score must be 1-5');
    }
    const isRider = Number(ride.rider_id) === me.id;
    const rateeId = isRider ? Number(ride.driver_user_id) : Number(ride.rider_id);
    if (!rateeId) throw new BadRequestException('No counterparty to rate');
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM ride_ratings WHERE ride_id = :r AND rater_id = :u`, { r: rideId, u: me.id });
    if (existing[0]) {
      await this.oracle.execute(
        `UPDATE ride_ratings SET score = :s, review_text = :c WHERE id = :id`,
        { s: dto.score, c: dto.comment ?? null, id: existing[0].id });
      return { id: existing[0].id, updated: true };
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO ride_ratings (id, ride_id, rater_id, ratee_id, score, review_text, created_at)
         VALUES (ride_ratings_seq.NEXTVAL, :r, :u, :ratee, :s, :c, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { r: rideId, u: me.id, ratee: rateeId, s: dto.score, c: dto.comment ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
      const nid = r.outBinds.newId as number | number[];
      return (Array.isArray(nid) ? nid[0] : nid) as number;
    });
    return { id, created: true };
  }

  rideRatings(rideId: number) {
    return this.oracle.query(
      `SELECT rr.id, rr.score, rr.review_text AS comment, rr.created_at AS createdAt,
              u.username AS raterUsername, u.display_name AS raterName
       FROM ride_ratings rr JOIN users u ON u.id = rr.rater_id
       WHERE rr.ride_id = :r ORDER BY rr.id`,
      { r: rideId });
  }

  /** Rider-facing live tracking: driver position for active rides. */
  async trackRide(me: AuthUser, rideId: number) {
    const ride = await this.getRide(rideId, me);
    return {
      rideId,
      status: ride.status,
      driver: ride.driver_user_id ? {
        userId: ride.driver_user_id,
        name: ride.driver_name,
        lat: ride.driver_lat,
        lng: ride.driver_lng,
        updatedAt: ride.driver_location_at,
      } : null,
      pickup: { lat: ride.pickup_lat, lng: ride.pickup_lng },
      drop: { lat: ride.drop_lat, lng: ride.drop_lng },
    };
  }
}
