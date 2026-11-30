import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class FamilyService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  private async membership(me: AuthUser, familyId: number) {
    const rows = await this.oracle.query<{ id: number; role: string; status: string }>(
      `SELECT id, role, status FROM family_members
       WHERE family_id = :fid AND user_id = :u`,
      { fid: familyId, u: me.id });
    return rows[0] ?? null;
  }

  private async requireMember(me: AuthUser, familyId: number, minRole?: 'ADMIN') {
    const m = await this.membership(me, familyId);
    if (!m || m.status !== 'ACTIVE') throw new ForbiddenException('Not a family member');
    if (minRole === 'ADMIN' && m.role !== 'ADMIN' && !this.isAdmin(me)) {
      throw new ForbiddenException('Family admin only');
    }
    return m;
  }

  // ---------- families ----------
  async myFamilies(me: AuthUser) {
    return this.oracle.query(
      `SELECT f.id, f.name, f.created_at AS createdAt, f.created_by AS createdBy,
              m.role, m.status AS myStatus, m.joined_at AS joinedAt,
              (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id AND fm.status = 'ACTIVE') AS memberCount
       FROM family_members m JOIN families f ON f.id = m.family_id
       WHERE m.user_id = :u AND m.status IN ('ACTIVE','INVITED')
       ORDER BY f.name`,
      { u: me.id });
  }

  async createFamily(me: AuthUser, name: string) {
    if (!name?.trim()) throw new BadRequestException('Family name is required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO families (id, name, created_by, created_at)
         VALUES (families_seq.NEXTVAL, :n, :u, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { n: name.trim().slice(0, 200), u: me.id, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      const fid = r.outBinds.newId as number;
      await conn.execute(
        `INSERT INTO family_members (id, family_id, user_id, role, status, invited_by, joined_at, created_at)
         VALUES (family_members_seq.NEXTVAL, :fid, :u, 'ADMIN', 'ACTIVE', :u, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { fid, u: me.id });
      return fid;
    });
    return { id };
  }

  async getFamily(me: AuthUser, familyId: number) {
    await this.requireMember(me, familyId);
    const fam = await this.oracle.query(
      `SELECT f.id, f.name, f.created_at AS createdAt, f.created_by AS createdBy
       FROM families f WHERE f.id = :id`, { id: familyId });
    if (!fam[0]) throw new NotFoundException('Family not found');
    const members = await this.oracle.query(
      `SELECT m.id, m.user_id AS userId, m.role, m.status, m.joined_at AS joinedAt,
              u.username, u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM family_members m JOIN users u ON u.id = m.user_id
       WHERE m.family_id = :fid ORDER BY m.role DESC, m.joined_at`,
      { fid: familyId });
    return { ...(fam[0] as Record<string, unknown>), members };
  }

  async invite(me: AuthUser, familyId: number, userId: number) {
    await this.requireMember(me, familyId, 'ADMIN');
    const target = await this.oracle.query<{ id: number }>(
      `SELECT id FROM users WHERE id = :u AND deleted_at IS NULL AND status = 'ACTIVE'`, { u: userId });
    if (!target[0]) throw new NotFoundException('User not found');
    try {
      await this.oracle.execute(
        `INSERT INTO family_members (id, family_id, user_id, role, status, invited_by, created_at)
         VALUES (family_members_seq.NEXTVAL, :fid, :u, 'MEMBER', 'INVITED', :inv, SYSTIMESTAMP)`,
        { fid: familyId, u: userId, inv: me.id });
    } catch (e) {
      if ((e as { errorNum?: number }).errorNum === 1) {
        // re-invite a LEFT member
        await this.oracle.execute(
          `UPDATE family_members SET status = 'INVITED', invited_by = :inv
           WHERE family_id = :fid AND user_id = :u`,
          { fid: familyId, u: userId, inv: me.id });
        return { invited: true, reactivated: true };
      }
      throw e;
    }
    return { invited: true };
  }

  async respondInvite(me: AuthUser, familyId: number, accept: boolean) {
    const n = await this.oracle.execute(
      `UPDATE family_members SET status = :s, joined_at = CASE WHEN :s = 'ACTIVE' THEN SYSTIMESTAMP ELSE joined_at END
       WHERE family_id = :fid AND user_id = :u AND status = 'INVITED'`,
      { s: accept ? 'ACTIVE' : 'LEFT', fid: familyId, u: me.id });
    if (!n) throw new NotFoundException('No pending invite');
    return { status: accept ? 'ACTIVE' : 'LEFT' };
  }

  async setRole(me: AuthUser, familyId: number, memberId: number, role: string) {
    await this.requireMember(me, familyId, 'ADMIN');
    if (!['ADMIN', 'MEMBER'].includes(role)) throw new BadRequestException('Invalid role');
    const target = await this.oracle.query<{ user_id: number; status: string }>(
      `SELECT user_id, status FROM family_members WHERE id = :id AND family_id = :fid`,
      { id: memberId, fid: familyId });
    if (!target[0] || target[0].status !== 'ACTIVE') throw new NotFoundException('Member not found');
    if (Number(target[0].user_id) === me.id) throw new BadRequestException('Cannot change your own role');
    await this.oracle.execute(
      `UPDATE family_members SET role = :r WHERE id = :id`, { r: role, id: memberId });
    return { id: memberId, role };
  }

  async removeMember(me: AuthUser, familyId: number, memberId: number) {
    const m = await this.requireMember(me, familyId);
    const target = await this.oracle.query<{ user_id: number; role: string }>(
      `SELECT user_id, role FROM family_members WHERE id = :id AND family_id = :fid`,
      { id: memberId, fid: familyId });
    if (!target[0]) throw new NotFoundException('Member not found');
    const isSelf = Number(target[0].user_id) === me.id;
    const isAdminTarget = target[0].role === 'ADMIN';
    if (!isSelf && (m.role !== 'ADMIN' || isAdminTarget) && !this.isAdmin(me)) {
      throw new ForbiddenException('Only a family admin can remove others');
    }
    await this.oracle.execute(
      `UPDATE family_members SET status = 'LEFT' WHERE id = :id`, { id: memberId });
    return { removed: true };
  }

  async leave(me: AuthUser, familyId: number) {
    return this.removeMember(me, familyId,
      Number((await this.oracle.query<{ id: number }>(
        `SELECT id FROM family_members WHERE family_id = :fid AND user_id = :u`,
        { fid: familyId, u: me.id }))[0]?.id ?? -1));
  }

  // ---------- events ----------
  async listEvents(me: AuthUser, familyId: number) {
    await this.requireMember(me, familyId);
    return this.oracle.query(
      `SELECT e.id, e.title, e.event_at AS eventAt, e.location, e.created_at AS createdAt,
              u.display_name AS createdByName
       FROM family_events e JOIN users u ON u.id = e.created_by
       WHERE e.family_id = :fid ORDER BY e.event_at FETCH FIRST 200 ROWS ONLY`,
      { fid: familyId });
  }

  async addEvent(me: AuthUser, familyId: number, dto: { title: string; eventAt: string; location?: string }) {
    await this.requireMember(me, familyId);
    if (!dto.title?.trim() || !dto.eventAt) throw new BadRequestException('title and eventAt required');
    const when = new Date(dto.eventAt);
    if (Number.isNaN(when.getTime())) throw new BadRequestException('Invalid eventAt');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO family_events (id, family_id, title, event_at, location, created_by, created_at)
         VALUES (family_events_seq.NEXTVAL, :fid, :t, :when, :loc, :u, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { fid: familyId, t: dto.title.trim().slice(0, 300), when, loc: dto.location ?? null, u: me.id,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async deleteEvent(me: AuthUser, eventId: number) {
    const rows = await this.oracle.query<{ family_id: number; created_by: number }>(
      `SELECT family_id, created_by FROM family_events WHERE id = :id`, { id: eventId });
    if (!rows[0]) throw new NotFoundException('Event not found');
    await this.requireMember(me, rows[0].family_id);
    if (rows[0].created_by !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your event');
    await this.oracle.execute(`DELETE FROM family_events WHERE id = :id`, { id: eventId });
    return { deleted: true };
  }

  // ---------- shared list ----------
  async listItems(me: AuthUser, familyId: number) {
    await this.requireMember(me, familyId);
    return this.oracle.query(
      `SELECT i.id, i.title, i.done, i.created_at AS createdAt,
              u.display_name AS createdByName
       FROM family_items i JOIN users u ON u.id = i.created_by
       WHERE i.family_id = :fid ORDER BY i.done, i.created_at DESC FETCH FIRST 200 ROWS ONLY`,
      { fid: familyId });
  }

  async addItem(me: AuthUser, familyId: number, title: string) {
    await this.requireMember(me, familyId);
    if (!title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO family_items (id, family_id, title, done, created_by, created_at)
         VALUES (family_items_seq.NEXTVAL, :fid, :t, 0, :u, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { fid: familyId, t: title.trim().slice(0, 300), u: me.id,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async toggleItem(me: AuthUser, itemId: number) {
    const rows = await this.oracle.query<{ family_id: number }>(
      `SELECT family_id FROM family_items WHERE id = :id`, { id: itemId });
    if (!rows[0]) throw new NotFoundException('Item not found');
    await this.requireMember(me, rows[0].family_id);
    await this.oracle.execute(
      `UPDATE family_items SET done = CASE WHEN done = 1 THEN 0 ELSE 1 END WHERE id = :id`,
      { id: itemId });
    return { id: itemId, toggled: true };
  }

  async deleteItem(me: AuthUser, itemId: number) {
    const rows = await this.oracle.query<{ family_id: number; created_by: number }>(
      `SELECT family_id, created_by FROM family_items WHERE id = :id`, { id: itemId });
    if (!rows[0]) throw new NotFoundException('Item not found');
    await this.requireMember(me, rows[0].family_id);
    const m = await this.requireMember(me, rows[0].family_id);
    if (rows[0].created_by !== me.id && m.role !== 'ADMIN' && !this.isAdmin(me)) {
      throw new ForbiddenException('Not allowed');
    }
    await this.oracle.execute(`DELETE FROM family_items WHERE id = :id`, { id: itemId });
    return { deleted: true };
  }
}
