import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

const COMMUNITY_TYPES = ['DISTRICT', 'UPAZILA', 'AREA'];
const LISTING_TYPES = ['LOST_FOUND', 'VOLUNTEER', 'INITIATIVE', 'JOB', 'OTHER'];

@Injectable()
export class CommunityService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  private async membership(me: AuthUser, communityId: number) {
    const rows = await this.oracle.query<{ id: number; role: string; status: string }>(
      `SELECT id, role, status FROM community_members
       WHERE community_id = :cid AND user_id = :u`,
      { cid: communityId, u: me.id });
    return rows[0] ?? null;
  }

  private async requireMember(me: AuthUser, communityId: number, minRole?: 'ADMIN' | 'MODERATOR') {
    const m = await this.membership(me, communityId);
    if (!m || m.status !== 'ACTIVE') throw new ForbiddenException('Not a community member');
    if (minRole) {
      const rank = { MEMBER: 0, MODERATOR: 1, ADMIN: 2 };
      if (rank[m.role as keyof typeof rank] < rank[minRole] && !this.isAdmin(me)) {
        throw new ForbiddenException(`${minRole} role required`);
      }
    }
    return m;
  }

  // ---------- communities ----------
  async listCommunities(q?: { type?: string; districtId?: number; upazilaId?: number; mine?: boolean }, me?: AuthUser) {
    const clauses: string[] = [`c.status = 'ACTIVE'`];
    const binds: Record<string, unknown> = {};
    if (q?.type && COMMUNITY_TYPES.includes(q.type)) { clauses.push(`c.community_type = :t`); binds.t = q.type; }
    if (q?.districtId) { clauses.push(`c.district_id = :did`); binds.did = q.districtId; }
    if (q?.upazilaId) { clauses.push(`c.upazila_id = :uid2`); binds.uid2 = q.upazilaId; }
    if (q?.mine && me) {
      clauses.push(`EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = :mu AND cm.status = 'ACTIVE')`);
      binds.mu = me.id;
    }
    return this.oracle.query(
      `SELECT c.id, c.name, c.community_type AS communityType, c.district_id AS districtId,
              c.upazila_id AS upazilaId, c.description, c.members_count AS membersCount,
              c.created_at AS createdAt, dist.name_en AS districtName, up.name_en AS upazilaName,
              (SELECT cm.role FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = :mu2 AND cm.status = 'ACTIVE') AS myRole
       FROM communities c
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN upazilas up ON up.id = c.upazila_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.members_count DESC, c.name FETCH FIRST 100 ROWS ONLY`,
      { ...binds, mu2: me?.id ?? -1 });
  }

  async getCommunity(id: number, me?: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT c.*, dist.name_en AS districtName, up.name_en AS upazilaName
       FROM communities c
       LEFT JOIN districts dist ON dist.id = c.district_id
       LEFT JOIN upazilas up ON up.id = c.upazila_id
       WHERE c.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Community not found');
    let myRole: string | null = null;
    if (me) {
      const m = await this.membership(me, id);
      myRole = m?.status === 'ACTIVE' ? m.role : null;
    }
    return { ...(rows[0] as Record<string, unknown>), myRole };
  }

  async createCommunity(me: AuthUser, dto: {
    name: string; communityType: string; districtId?: number; upazilaId?: number;
    description?: string; avatarMediaId?: number;
  }) {
    if (!dto.name?.trim()) throw new BadRequestException('name required');
    if (!COMMUNITY_TYPES.includes(dto.communityType)) throw new BadRequestException('Invalid communityType');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO communities (id, name, community_type, district_id, upazila_id,
           description, avatar_media_id, created_by, members_count, status, created_at)
         VALUES (communities_seq.NEXTVAL, :n, :t, :did, :uid2, :d, :av, :u, 1, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          n: dto.name.trim().slice(0, 200), t: dto.communityType,
          did: dto.districtId ?? null, uid2: dto.upazilaId ?? null,
          d: dto.description ?? null, av: dto.avatarMediaId ?? null, u: me.id,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const cid = r.outBinds.newId as number;
      await conn.execute(
        `INSERT INTO community_members (id, community_id, user_id, role, status, joined_at)
         VALUES (community_members_seq.NEXTVAL, :cid, :u, 'ADMIN', 'ACTIVE', SYSTIMESTAMP)`,
        { cid, u: me.id });
      return cid;
    });
    return { id };
  }

  async join(me: AuthUser, communityId: number) {
    const comm = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM communities WHERE id = :id`, { id: communityId });
    if (!comm[0] || comm[0].status !== 'ACTIVE') throw new NotFoundException('Community not found');
    const existing = await this.membership(me, communityId);
    if (existing?.status === 'ACTIVE') return { status: 'ACTIVE', already: true };
    if (existing?.status === 'BANNED') throw new ForbiddenException('You are banned from this community');
    try {
      await this.oracle.execute(
        `INSERT INTO community_members (id, community_id, user_id, role, status, joined_at)
         VALUES (community_members_seq.NEXTVAL, :cid, :u, 'MEMBER', 'ACTIVE', SYSTIMESTAMP)`,
        { cid: communityId, u: me.id });
      await this.bumpMembers(communityId, 1);
      return { status: 'ACTIVE' };
    } catch (e) {
      if ((e as { errorNum?: number }).errorNum === 1) {
        await this.oracle.execute(
          `UPDATE community_members SET status = 'ACTIVE' WHERE community_id = :cid AND user_id = :u`,
          { cid: communityId, u: me.id });
        await this.bumpMembers(communityId, 1);
        return { status: 'ACTIVE', rejoined: true };
      }
      throw e;
    }
  }

  async leave(me: AuthUser, communityId: number) {
    const m = await this.membership(me, communityId);
    if (!m || m.status !== 'ACTIVE') throw new NotFoundException('Not a member');
    await this.oracle.execute(
      `DELETE FROM community_members WHERE community_id = :cid AND user_id = :u`,
      { cid: communityId, u: me.id });
    await this.bumpMembers(communityId, -1);
    return { left: true };
  }

  private async bumpMembers(communityId: number, delta: number) {
    await this.oracle.execute(
      `UPDATE communities SET members_count = GREATEST(0, members_count + :d) WHERE id = :id`,
      { d: delta, id: communityId });
  }

  async setMemberRole(me: AuthUser, communityId: number, userId: number, role: string) {
    await this.requireMember(me, communityId, 'ADMIN');
    if (!['MODERATOR', 'MEMBER'].includes(role)) throw new BadRequestException('Invalid role');
    if (userId === me.id && !this.isAdmin(me)) throw new BadRequestException('Cannot change own role');
    const n = await this.oracle.execute(
      `UPDATE community_members SET role = :r
       WHERE community_id = :cid AND user_id = :u AND status = 'ACTIVE'`,
      { r: role, cid: communityId, u: userId });
    if (!n) throw new NotFoundException('Member not found');
    return { userId, role };
  }

  async banMember(me: AuthUser, communityId: number, userId: number) {
    await this.requireMember(me, communityId, 'MODERATOR');
    if (userId === me.id) throw new BadRequestException('Cannot ban yourself');
    const n = await this.oracle.execute(
      `UPDATE community_members SET status = 'BANNED'
       WHERE community_id = :cid AND user_id = :u AND status = 'ACTIVE'`,
      { cid: communityId, u: userId });
    if (!n) throw new NotFoundException('Member not found');
    await this.bumpMembers(communityId, -1);
    return { banned: true };
  }

  async members(me: AuthUser, communityId: number) {
    await this.requireMember(me, communityId);
    return this.oracle.query(
      `SELECT m.user_id AS userId, m.role, m.status, m.joined_at AS joinedAt,
              u.username, u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM community_members m JOIN users u ON u.id = m.user_id
       WHERE m.community_id = :cid AND m.status = 'ACTIVE'
       ORDER BY CASE m.role WHEN 'ADMIN' THEN 0 WHEN 'MODERATOR' THEN 1 ELSE 2 END, m.joined_at
       FETCH FIRST 200 ROWS ONLY`,
      { cid: communityId });
  }

  // ---------- announcements ----------
  async listAnnouncements(me: AuthUser, communityId: number) {
    await this.requireMember(me, communityId);
    return this.oracle.query(
      `SELECT a.id, a.title, a.body, a.is_pinned AS isPinned, a.created_at AS createdAt,
              u.display_name AS authorName, u.username AS authorUsername
       FROM community_announcements a JOIN users u ON u.id = a.author_id
       WHERE a.community_id = :cid ORDER BY a.is_pinned DESC, a.created_at DESC
       FETCH FIRST 100 ROWS ONLY`,
      { cid: communityId });
  }

  async addAnnouncement(me: AuthUser, communityId: number, dto: { title: string; body?: string }) {
    await this.requireMember(me, communityId, 'MODERATOR');
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO community_announcements (id, community_id, author_id, title, body, is_pinned, created_at)
         VALUES (community_announcements_seq.NEXTVAL, :cid, :u, :t, :b, 0, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { cid: communityId, u: me.id, t: dto.title.trim().slice(0, 300), b: dto.body ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async pinAnnouncement(me: AuthUser, announcementId: number, pinned: boolean) {
    const rows = await this.oracle.query<{ community_id: number }>(
      `SELECT community_id FROM community_announcements WHERE id = :id`, { id: announcementId });
    if (!rows[0]) throw new NotFoundException('Announcement not found');
    await this.requireMember(me, rows[0].community_id, 'MODERATOR');
    await this.oracle.execute(
      `UPDATE community_announcements SET is_pinned = :p WHERE id = :id`,
      { p: pinned ? 1 : 0, id: announcementId });
    return { id: announcementId, pinned };
  }

  // ---------- listings (lost & found, volunteers, initiatives…) ----------
  async listListings(me: AuthUser, communityId: number, type?: string) {
    await this.requireMember(me, communityId);
    const validType = type && LISTING_TYPES.includes(type) ? type : null;
    return validType
      ? this.oracle.query(
          `SELECT l.id, l.listing_type AS listingType, l.title, l.description, l.status,
                  l.created_at AS createdAt, u.display_name AS authorName, u.username AS authorUsername
           FROM community_listings l JOIN users u ON u.id = l.author_id
           WHERE l.community_id = :cid AND l.status = 'ACTIVE' AND l.listing_type = :lt
           ORDER BY l.created_at DESC FETCH FIRST 100 ROWS ONLY`,
          { cid: communityId, lt: validType })
      : this.oracle.query(
          `SELECT l.id, l.listing_type AS listingType, l.title, l.description, l.status,
                  l.created_at AS createdAt, u.display_name AS authorName, u.username AS authorUsername
           FROM community_listings l JOIN users u ON u.id = l.author_id
           WHERE l.community_id = :cid AND l.status = 'ACTIVE'
           ORDER BY l.created_at DESC FETCH FIRST 100 ROWS ONLY`,
          { cid: communityId });
  }

  async addListing(me: AuthUser, communityId: number, dto: {
    listingType: string; title: string; description?: string;
  }) {
    await this.requireMember(me, communityId);
    if (!LISTING_TYPES.includes(dto.listingType)) throw new BadRequestException('Invalid listingType');
    if (!dto.title?.trim()) throw new BadRequestException('title required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO community_listings (id, community_id, author_id, listing_type, title,
           description, status, created_at)
         VALUES (community_listings_seq.NEXTVAL, :cid, :u, :lt, :t, :d, 'ACTIVE', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { cid: communityId, u: me.id, lt: dto.listingType, t: dto.title.trim().slice(0, 300),
          d: dto.description ?? null, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async closeListing(me: AuthUser, listingId: number) {
    const rows = await this.oracle.query<{ community_id: number; author_id: number }>(
      `SELECT community_id, author_id FROM community_listings WHERE id = :id`, { id: listingId });
    if (!rows[0]) throw new NotFoundException('Listing not found');
    await this.requireMember(me, rows[0].community_id);
    if (rows[0].author_id !== me.id) {
      await this.requireMember(me, rows[0].community_id, 'MODERATOR');
    }
    await this.oracle.execute(
      `UPDATE community_listings SET status = 'CLOSED', updated_at = SYSTIMESTAMP WHERE id = :id`,
      { id: listingId });
    return { id: listingId, status: 'CLOSED' };
  }
}
