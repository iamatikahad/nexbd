import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { BloodService } from './blood.service';
import { CreateAmbulanceDto, CreateTripDto, TripStatusDto } from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class AmbulanceService {
  constructor(
    private readonly oracle: OracleService,
    private readonly blood: BloodService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  async register(me: AuthUser, dto: CreateAmbulanceDto) {
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO ambulance_profiles (id, owner_id, name, plate_number, vehicle_type,
         driver_name, driver_phone, status, created_at)
       VALUES (ambulances_seq.NEXTVAL, :u, :n, :plate, :vt, :dn, :dp, 'ACTIVE', SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        u: me.id, n: dto.name, plate: dto.plateNumber, vt: dto.vehicleType ?? null,
        dn: dto.driverName ?? null, dp: dto.driverPhone ?? null,
      }));
    await this.blood.audit(me.id, 'ambulance.register', 'ambulance_profiles', id);
    return { id };
  }

  async myAmbulances(me: AuthUser) {
    return this.oracle.query(
      `SELECT a.id, a.name, a.plate_number AS plateNumber, a.vehicle_type AS vehicleType,
              a.driver_name AS driverName, a.driver_phone AS driverPhone, a.status,
              a.created_at AS createdAt,
              (SELECT COUNT(*) FROM ambulance_trips t WHERE t.ambulance_id = a.id) AS tripCount
       FROM ambulance_profiles a WHERE a.owner_id = :u ORDER BY a.id DESC`,
      { u: me.id });
  }

  async listAmbulances() {
    return this.oracle.query(
      `SELECT a.id, a.name, a.plate_number AS plateNumber, a.vehicle_type AS vehicleType,
              a.driver_name AS driverName, a.driver_phone AS driverPhone, a.status,
              u.display_name AS ownerName
       FROM ambulance_profiles a JOIN users u ON u.id = a.owner_id
       WHERE a.status = 'ACTIVE' ORDER BY a.id DESC FETCH FIRST 100 ROWS ONLY`);
  }

  private async requireOwner(me: AuthUser, ambulanceId: number) {
    const rows = await this.oracle.query<{ ownerid: number; status: string }>(
      `SELECT owner_id AS ownerId, status FROM ambulance_profiles WHERE id = :id`,
      { id: ambulanceId });
    if (!rows[0]) throw new NotFoundException('Ambulance not found');
    if (!this.isAdmin(me) && rows[0].ownerid !== me.id) {
      throw new ForbiddenException('Not authorized');
    }
    return rows[0];
  }

  async createTrip(me: AuthUser, dto: CreateTripDto) {
    await this.requireOwner(me, dto.ambulanceId);
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO ambulance_trips (id, ambulance_id, request_id, pickup_address, dest_address,
         patient_note, status, assigned_driver, notes, created_by, created_at)
       VALUES (ambulance_trips_seq.NEXTVAL, :a, :r, :pick, :dest, :pn, 'REQUESTED', :drv, :notes, :u, SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        a: dto.ambulanceId, r: dto.requestId ?? null, pick: dto.pickupAddress,
        dest: dto.destAddress, pn: dto.patientNote ?? null, drv: dto.assignedDriver ?? null,
        notes: dto.notes ?? null, u: me.id,
      }));
    await this.blood.audit(me.id, 'ambulance.trip_create', 'ambulance_trips', id);
    return { id, status: 'REQUESTED' };
  }

  async tripStatus(me: AuthUser, tripId: number, dto: TripStatusDto) {
    const rows = await this.oracle.query<{ ambulanceid: number; status: string }>(
      `SELECT ambulance_id AS ambulanceId, status FROM ambulance_trips WHERE id = :id`,
      { id: tripId });
    if (!rows[0]) throw new NotFoundException('Trip not found');
    await this.requireOwner(me, rows[0].ambulanceid);
    const done = ['COMPLETED', 'CANCELLED'].includes(rows[0].status);
    if (done) throw new BadRequestException(`Trip already ${rows[0].status.toLowerCase()}`);
    await this.oracle.execute(
      `UPDATE ambulance_trips SET status = :st,
         completed_at = CASE WHEN :st IN ('COMPLETED','CANCELLED') THEN SYSTIMESTAMP ELSE completed_at END,
         notes = NVL(:notes, notes)
       WHERE id = :id`,
      { st: dto.status, notes: dto.notes ?? null, id: tripId });
    await this.blood.audit(me.id, 'ambulance.trip_status', 'ambulance_trips', tripId, dto.status);
    return { id: tripId, status: dto.status };
  }

  async trips(me: AuthUser, ambulanceId?: number) {
    const ambIds = ambulanceId
      ? [ambulanceId]
      : (await this.myAmbulances(me)).map((a) => (a as { id: number }).id);
    if (!ambIds.length) return [];
    return this.oracle.query(
      `SELECT t.id, t.ambulance_id AS ambulanceId, a.name AS ambulanceName,
              t.request_id AS requestId, t.pickup_address AS pickupAddress,
              t.dest_address AS destAddress, t.patient_note AS patientNote,
              t.status, t.assigned_driver AS assignedDriver, t.notes,
              t.created_at AS createdAt, t.completed_at AS completedAt
       FROM ambulance_trips t JOIN ambulance_profiles a ON a.id = t.ambulance_id
       WHERE t.ambulance_id IN (${ambIds.join(',')}) ORDER BY t.id DESC FETCH FIRST 100 ROWS ONLY`);
  }
}
