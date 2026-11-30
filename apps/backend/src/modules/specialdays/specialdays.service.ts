import { Injectable, NotFoundException } from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

export interface SpecialDayDto {
  title: string;
  greeting?: string;
  theme?: string;
  imageUrl?: string;
  startDate?: string | null;
  endDate?: string | null;
  monthDay?: string | null;
  priority?: number;
  enabled?: boolean;
  notes?: string;
}

/** Today's date in Asia/Dhaka as YYYY-MM-DD. */
function dhakaToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

const COLS = `id, title, greeting, theme, image_url AS imageUrl, start_date AS startDate,
  end_date AS endDate, month_day AS monthDay, priority, enabled, notes,
  created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt`;

@Injectable()
export class SpecialDaysService {
  constructor(private readonly oracle: OracleService) {}

  /** Banner for today (Dhaka). Highest priority wins; ties -> earliest id. */
  async today() {
    const rows = await this.oracle.query(
      `SELECT id, title, greeting, theme, image_url AS imageUrl
       FROM special_day_events
       WHERE enabled = 1 AND (
         (start_date IS NOT NULL
           AND TRUNC(start_date) <= TO_DATE(:d, 'YYYY-MM-DD')
           AND (end_date IS NULL OR TRUNC(end_date) >= TO_DATE(:d, 'YYYY-MM-DD')))
         OR (month_day IS NOT NULL
           AND month_day = TO_CHAR(TO_DATE(:d, 'YYYY-MM-DD'), 'MM-DD'))
       )
       ORDER BY priority DESC, id FETCH FIRST 1 ROWS ONLY`,
      { d: dhakaToday() });
    return rows[0] ?? null;
  }

  async list() {
    return this.oracle.query(
      `SELECT ${COLS} FROM special_day_events ORDER BY priority DESC, id`);
  }

  async get(id: number) {
    const rows = await this.oracle.query(
      `SELECT ${COLS} FROM special_day_events WHERE id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Event not found');
    return rows[0];
  }

  async create(me: AuthUser, dto: SpecialDayDto) {
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO special_day_events
           (title, greeting, theme, image_url, start_date, end_date, month_day,
            priority, enabled, notes, created_by, created_at)
         VALUES (:title, :greeting, :theme, :imageUrl,
            TO_DATE(:startDate,'YYYY-MM-DD'), TO_DATE(:endDate,'YYYY-MM-DD'), :monthDay,
            :priority, :enabled, :notes, :cbid, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          title: dto.title, greeting: dto.greeting ?? null, theme: dto.theme ?? 'default',
          imageUrl: dto.imageUrl ?? null,
          startDate: dto.startDate || null, endDate: dto.endDate || null,
          monthDay: dto.monthDay || null,
          priority: dto.priority ?? 0, enabled: dto.enabled === false ? 0 : 1,
          notes: dto.notes ?? null, cbid: me.id,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        });
      return r.outBinds.newId as number;
    });
    return this.get(id);
  }

  async update(id: number, dto: SpecialDayDto) {
    await this.get(id);
    await this.oracle.execute(
      `UPDATE special_day_events SET
         title = NVL(:title, title),
         greeting = NVL(:greeting, greeting),
         theme = NVL(:theme, theme),
         image_url = :imageUrl,
         start_date = TO_DATE(:startDate,'YYYY-MM-DD'),
         end_date = TO_DATE(:endDate,'YYYY-MM-DD'),
         month_day = :monthDay,
         priority = NVL(:priority, priority),
         enabled = NVL(:enabled, enabled),
         notes = :notes,
         updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      {
        id, title: dto.title ?? null, greeting: dto.greeting ?? null, theme: dto.theme ?? null,
        imageUrl: dto.imageUrl ?? null,
        startDate: dto.startDate || null, endDate: dto.endDate || null,
        monthDay: dto.monthDay ?? null,
        priority: dto.priority ?? null,
        enabled: dto.enabled === undefined ? null : (dto.enabled ? 1 : 0),
        notes: dto.notes ?? null,
      });
    return this.get(id);
  }

  async remove(id: number) {
    await this.get(id);
    await this.oracle.execute(`DELETE FROM special_day_events WHERE id = :id`, { id });
    return { deleted: true };
  }
}
