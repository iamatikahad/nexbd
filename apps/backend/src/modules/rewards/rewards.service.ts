import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const REWARD_TYPES = ['EARN', 'REDEEM', 'EXPIRE', 'ADJUST'];

@Injectable()
export class RewardsService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  /** Current points balance = sum of ledger entries (never stored/fabricated). */
  async balance(userId: number) {
    const rows = await this.oracle.query<{ b: number }>(
      `SELECT NVL(SUM(points), 0) AS b FROM reward_entries WHERE user_id = :u`,
      { u: userId });
    return Number(rows[0]?.b ?? 0);
  }

  async dashboard(me: AuthUser) {
    const bal = await this.balance(me.id);
    const recent = await this.oracle.query(
      `SELECT id, points, entry_type AS entryType, ref_type AS refType, ref_id AS refId,
              balance_after AS balanceAfter, note, created_at AS createdAt
       FROM reward_entries WHERE user_id = :u ORDER BY id DESC FETCH FIRST 20 ROWS ONLY`,
      { u: me.id });
    const level = bal >= 10000 ? 'PLATINUM' : bal >= 5000 ? 'GOLD' : bal >= 1000 ? 'SILVER' : 'BRONZE';
    return { balance: bal, level, recent };
  }

  async history(me: AuthUser, page = 1) {
    const offset = Math.max(0, (page - 1) * 50);
    return this.oracle.query(
      `SELECT id, points, entry_type AS entryType, ref_type AS refType, ref_id AS refId,
              balance_after AS balanceAfter, note, created_at AS createdAt
       FROM reward_entries WHERE user_id = :u ORDER BY id DESC
       OFFSET :off ROWS FETCH NEXT 50 ROWS ONLY`,
      { u: me.id, off: offset });
  }

  /** Append a ledger entry atomically with balance_after snapshot. */
  async postEntry(userId: number, points: number, entryType: string,
                  refType?: string, refId?: number, note?: string) {
    if (!REWARD_TYPES.includes(entryType)) throw new BadRequestException('Invalid entryType');
    if (!Number.isFinite(points) || points === 0) throw new BadRequestException('points must be non-zero');
    return this.oracle.transaction(async (conn) => {
      const balRows = await conn.execute(
        `SELECT NVL(SUM(points), 0) AS b FROM reward_entries WHERE user_id = :u`,
        { u: userId });
      const current = Number((balRows.rows?.[0] as { b: number })?.b ?? 0);
      const after = current + points;
      if (after < 0) throw new BadRequestException('Insufficient reward points');
      const r = await conn.execute(
        `INSERT INTO reward_entries (id, user_id, points, entry_type, ref_type, ref_id,
           balance_after, note, created_at)
         VALUES (reward_entries_seq.NEXTVAL, :u, :p, :t, :rt, :ri, :ba, :n, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: userId, p: points, t: entryType, rt: refType ?? null, ri: refId ?? null,
          ba: after, n: note ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return { id: r.outBinds.newId as number, balanceAfter: after };
    });
  }

  /** Redeem points — creates a ledger entry; actual reward fulfillment is
   *  handled by the calling module (coupons/credits). Never invents value. */
  async redeem(me: AuthUser, points: number, note?: string) {
    const pts = Math.abs(Math.floor(points));
    if (pts <= 0) throw new BadRequestException('points must be positive');
    return this.postEntry(me.id, -pts, 'REDEEM', 'USER', me.id, note ?? 'Reward redemption');
  }

  // ---------- campaigns (admin) ----------
  async listCampaigns(me: AuthUser) {
    const admin = this.isAdmin(me);
    return this.oracle.query(
      `SELECT id, name, description, campaign_type AS campaignType, rules,
              starts_at AS startsAt, ends_at AS endsAt, budget_points AS budgetPoints,
              status, created_at AS createdAt
       FROM reward_campaigns
       WHERE (:admin = 1 OR status = 'ACTIVE')
       ORDER BY id DESC FETCH FIRST 100 ROWS ONLY`,
      { admin: admin ? 1 : 0 });
  }

  async upsertCampaign(me: AuthUser, id: number | null, dto: {
    name?: string; description?: string; campaignType?: string; rules?: unknown;
    startsAt?: string; endsAt?: string; budgetPoints?: number; status?: string;
  }) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    const fields = {
      name: dto.name ?? null, description: dto.description ?? null,
      campaign_type: dto.campaignType ?? 'PROMOTION',
      rules: dto.rules == null ? null : (typeof dto.rules === 'string' ? dto.rules : JSON.stringify(dto.rules)),
      starts_at: dto.startsAt ?? null, ends_at: dto.endsAt ?? null,
      budget_points: dto.budgetPoints ?? null,
      status: dto.status ?? 'DRAFT',
    };
    if (fields.status && !['DRAFT', 'ACTIVE', 'PAUSED', 'ENDED'].includes(fields.status)) {
      throw new BadRequestException('Invalid status');
    }
    if (id == null) {
      if (!fields.name) throw new BadRequestException('name required');
      const newId = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO reward_campaigns (id, name, description, campaign_type, rules,
             starts_at, ends_at, budget_points, status, created_at)
           VALUES (reward_campaigns_seq.NEXTVAL, :name, :description, :campaign_type, :rules,
             :starts_at, :ends_at, :budget_points, :status, SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { ...fields, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        );
        return r.outBinds.newId as number;
      });
      return { id: newId };
    }
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM reward_campaigns WHERE id = :id`, { id });
    if (!existing[0]) throw new NotFoundException('Campaign not found');
    const sets: string[] = [];
    const binds: Record<string, unknown> = { id };
    const map: Record<string, string> = {
      name: 'name', description: 'description', campaign_type: 'campaign_type', rules: 'rules',
      starts_at: 'starts_at', ends_at: 'ends_at', budget_points: 'budget_points', status: 'status',
    };
    for (const [k, col] of Object.entries(map)) {
      const v = (fields as Record<string, unknown>)[k];
      if (v !== undefined && v !== null) { sets.push(`${col} = :${col}`); binds[col] = v; }
    }
    if (!sets.length) return { id, updated: false };
    await this.oracle.execute(`UPDATE reward_campaigns SET ${sets.join(', ')} WHERE id = :id`, binds);
    return { id, updated: true };
  }
}
