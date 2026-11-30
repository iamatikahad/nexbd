import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import {
  BlockUserDto,
  CreateContactGroupDto,
  SendFriendRequestDto,
  SyncContactsDto,
} from './dto/friend.dto';

@Injectable()
export class FriendsService {
  constructor(private readonly oracle: OracleService) {}

  async sendRequest(me: AuthUser, dto: SendFriendRequestDto) {
    if (dto.userId === me.id) throw new BadRequestException('Cannot add yourself');
    const target = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM users WHERE id = :id AND deleted_at IS NULL`,
      { id: dto.userId },
    );
    if (!target[0]) throw new NotFoundException('User not found');
    if (target[0].status !== 'ACTIVE') throw new BadRequestException('User is not active');

    const existingFriend = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM friendships
       WHERE ((user_id = :me AND friend_id = :them) OR (user_id = :them AND friend_id = :me))
         AND status = 'ACCEPTED' AND deleted_at IS NULL`,
      { me: me.id, them: dto.userId },
    );
    if (existingFriend[0].c > 0) throw new ConflictException('Already friends');

    const pending = await this.oracle.query<{ id: number; status: string; sender_id: number }>(
      `SELECT id, status, sender_id FROM friend_requests
       WHERE ((sender_id = :me AND receiver_id = :them) OR (sender_id = :them AND receiver_id = :me))
         AND status = 'PENDING'`,
      { me: me.id, them: dto.userId },
    );
    if (pending[0]) {
      if (pending[0].sender_id === dto.userId) {
        // They already requested us — auto-accept
        return this.respond(me, pending[0].id, 'ACCEPTED');
      }
      throw new ConflictException('Friend request already pending');
    }

    await this.oracle.execute(
      `INSERT INTO friend_requests (id, sender_id, receiver_id, message, status, created_at)
       VALUES (friend_requests_seq.NEXTVAL, :sender, :receiver, :msg, 'PENDING', SYSTIMESTAMP)`,
      { sender: me.id, receiver: dto.userId, msg: dto.message ?? null },
    );
    return { sent: true };
  }

  async respond(me: AuthUser, requestId: number, action: 'ACCEPTED' | 'DECLINED') {
    const rows = await this.oracle.query<{ id: number; sender_id: number; receiver_id: number; status: string }>(
      `SELECT id, sender_id, receiver_id, status FROM friend_requests WHERE id = :id`,
      { id: requestId },
    );
    const req = rows[0];
    if (!req) throw new NotFoundException('Request not found');
    if (req.receiver_id !== me.id) throw new BadRequestException('Not your request');
    if (req.status !== 'PENDING') throw new ConflictException('Request already handled');

    await this.oracle.execute(
      `UPDATE friend_requests SET status = :status, responded_at = SYSTIMESTAMP WHERE id = :id`,
      { status: action, id: requestId },
    );

    if (action === 'ACCEPTED') {
      await this.oracle.transaction(async (conn) => {
        for (const [a, b] of [[req.sender_id, req.receiver_id], [req.receiver_id, req.sender_id]]) {
          await conn.execute(
            `MERGE INTO friendships f
             USING (SELECT :a AS user_id, :b AS friend_id FROM dual) s
             ON (f.user_id = s.user_id AND f.friend_id = s.friend_id)
             WHEN MATCHED THEN UPDATE SET f.status = 'ACCEPTED', f.deleted_at = NULL
             WHEN NOT MATCHED THEN INSERT (id, user_id, friend_id, status, created_at)
                  VALUES (friendships_seq.NEXTVAL, :a, :b, 'ACCEPTED', SYSTIMESTAMP)`,
            { a, b },
          );
        }
      });
    }
    return { status: action };
  }

  async cancelRequest(me: AuthUser, requestId: number) {
    const n = await this.oracle.execute(
      `UPDATE friend_requests SET status = 'CANCELLED', responded_at = SYSTIMESTAMP
       WHERE id = :id AND sender_id = :me AND status = 'PENDING'`,
      { id: requestId, me: me.id },
    );
    if (n === 0) throw new NotFoundException('Pending request not found');
    return { cancelled: true };
  }

  async listFriends(me: AuthUser) {
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio, f.created_at AS friends_since,
              f.friend_list AS friend_list
       FROM friendships f JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = :me AND f.status = 'ACCEPTED' AND f.deleted_at IS NULL
         AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
       ORDER BY CASE f.friend_list WHEN 'FAVORITE' THEN 0 WHEN 'CLOSE_FRIEND' THEN 1 ELSE 2 END,
                u.display_name`,
      { me: me.id },
    );
  }

  async pendingRequests(me: AuthUser) {
    return this.oracle.query(
      `SELECT fr.id, fr.message, fr.created_at, u.id AS user_id, u.username, u.display_name, u.avatar_url
       FROM friend_requests fr JOIN users u ON u.id = fr.sender_id
       WHERE fr.receiver_id = :me AND fr.status = 'PENDING' AND u.deleted_at IS NULL
       ORDER BY fr.id DESC`,
      { me: me.id },
    );
  }

  async sentRequests(me: AuthUser) {
    return this.oracle.query(
      `SELECT fr.id, fr.status, fr.created_at, u.id AS user_id, u.username, u.display_name, u.avatar_url
       FROM friend_requests fr JOIN users u ON u.id = fr.receiver_id
       WHERE fr.sender_id = :me AND fr.status = 'PENDING' AND u.deleted_at IS NULL
       ORDER BY fr.id DESC`,
      { me: me.id },
    );
  }

  async removeFriend(me: AuthUser, friendId: number) {
    await this.oracle.execute(
      `UPDATE friendships SET deleted_at = SYSTIMESTAMP
       WHERE status = 'ACCEPTED'
         AND ((user_id = :me AND friend_id = :f) OR (user_id = :f AND friend_id = :me))`,
      { me: me.id, f: friendId },
    );
    return { removed: true };
  }

  async block(me: AuthUser, dto: BlockUserDto) {
    await this.oracle.execute(
      `MERGE INTO blocked_users b
       USING (SELECT :me AS user_id, :them AS blocked_user_id FROM dual) s
       ON (b.user_id = s.user_id AND b.blocked_user_id = s.blocked_user_id)
       WHEN NOT MATCHED THEN INSERT (id, user_id, blocked_user_id, reason, created_at)
            VALUES (blocked_users_seq.NEXTVAL, :me, :them, :reason, SYSTIMESTAMP)`,
      { me: me.id, them: dto.userId, reason: dto.reason ?? null },
    );
    // Decline any pending requests between the two
    await this.oracle.execute(
      `UPDATE friend_requests SET status = 'BLOCKED', responded_at = SYSTIMESTAMP
       WHERE status = 'PENDING'
         AND ((sender_id = :me AND receiver_id = :them) OR (sender_id = :them AND receiver_id = :me))`,
      { me: me.id, them: dto.userId },
    );
    return { blocked: true };
  }

  async unblock(me: AuthUser, userId: number) {
    await this.oracle.execute(
      `DELETE FROM blocked_users WHERE user_id = :me AND blocked_user_id = :u`,
      { me: me.id, u: userId },
    );
    return { unblocked: true };
  }

  async listBlocked(me: AuthUser) {
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, b.created_at AS blocked_at
       FROM blocked_users b JOIN users u ON u.id = b.blocked_user_id
       WHERE b.user_id = :me ORDER BY b.id DESC`,
      { me: me.id },
    );
  }

  async syncContacts(me: AuthUser, dto: SyncContactsDto) {
    const results: { phone: string; matched: boolean; userId?: number }[] = [];
    const matchedUsers = new Map<number, { id: number; username: string | null; display_name: string | null; avatar_url: string | null }>();
    for (const c of dto.contacts.slice(0, 5000)) {
      const phone = c.phone.startsWith('+') ? c.phone : `+${c.phone.replace(/\D/g, '')}`;
      await this.oracle.execute(
        `MERGE INTO contacts ct
         USING (SELECT :owner AS owner_id, :phone AS phone FROM dual) s
         ON (ct.owner_id = s.owner_id AND ct.phone = s.phone)
         WHEN MATCHED THEN UPDATE SET ct.display_name = :name, ct.updated_at = SYSTIMESTAMP
         WHEN NOT MATCHED THEN INSERT (id, owner_id, phone, display_name, created_at, updated_at)
              VALUES (contacts_seq.NEXTVAL, :owner, :phone, :name, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { owner: me.id, phone, name: c.name ?? null },
      );
      const match = await this.oracle.query<{ id: number; username: string | null; display_name: string | null; avatar_url: string | null }>(
        `SELECT u.id, u.username, u.display_name, u.avatar_url FROM users u
         JOIN contacts ct ON ct.phone = u.phone
         WHERE ct.owner_id = :owner AND ct.phone = :phone AND u.deleted_at IS NULL`,
        { owner: me.id, phone },
      );
      if (match[0]) {
        await this.oracle.execute(
          `UPDATE contacts SET user_id = :usr, updated_at = SYSTIMESTAMP
           WHERE owner_id = :owner AND phone = :phone`,
          { usr: match[0].id, owner: me.id, phone },
        );
        matchedUsers.set(Number(match[0].id), {
          id: Number(match[0].id), username: match[0].username,
          display_name: match[0].display_name, avatar_url: match[0].avatar_url,
        });
        results.push({ phone, matched: true, userId: match[0].id });
      } else {
        results.push({ phone, matched: false });
      }
    }
    return {
      synced: results.length,
      matched: results.filter((r) => r.matched).length,
      users: [...matchedUsers.values()].slice(0, 200),
    };
  }

  async listContactGroups(me: AuthUser) {
    const groups = await this.oracle.query(
      `SELECT id, name, created_at FROM contact_groups WHERE owner_id = :me AND deleted_at IS NULL`,
      { me: me.id },
    );
    const out: Record<string, unknown>[] = [];
    for (const g of groups as { id: number; name: string; created_at: Date }[]) {
      const members = await this.oracle.query(
        `SELECT u.id, u.username, u.display_name, u.avatar_url
         FROM contact_group_members cgm JOIN users u ON u.id = cgm.user_id
         WHERE cgm.group_id = :gid`,
        { gid: g.id },
      );
      out.push({ ...g, members });
    }
    return out;
  }

  async createContactGroup(me: AuthUser, dto: CreateContactGroupDto) {
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO contact_groups (id, owner_id, name, created_at)
         VALUES (contact_groups_seq.NEXTVAL, :owner, :name, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { owner: me.id, name: dto.name, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      const groupId = r.outBinds.newId as number;
      for (const uid of dto.memberIds ?? []) {
        await conn.execute(
          `INSERT INTO contact_group_members (id, group_id, user_id, created_at)
           VALUES (contact_group_members_seq.NEXTVAL, :gid, :usr, SYSTIMESTAMP)`,
          { gid: groupId, usr: uid },
        );
      }
      return groupId;
    });
    return { id };
  }

  async restrict(me: AuthUser, userId: number) {
    await this.oracle.execute(
      `MERGE INTO user_restrictions r
       USING (SELECT :me AS user_id, :them AS restricted_user_id FROM dual) s
       ON (r.user_id = s.user_id AND r.restricted_user_id = s.restricted_user_id)
       WHEN NOT MATCHED THEN INSERT (id, user_id, restricted_user_id, created_at)
            VALUES (user_restrictions_seq.NEXTVAL, :me, :them, SYSTIMESTAMP)`,
      { me: me.id, them: userId },
    );
    return { restricted: true };
  }

  async unrestrict(me: AuthUser, userId: number) {
    await this.oracle.execute(
      `DELETE FROM user_restrictions WHERE user_id = :me AND restricted_user_id = :u`,
      { me: me.id, u: userId },
    );
    return { unrestricted: true };
  }

  async listRestricted(me: AuthUser) {
    return this.oracle.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, r.created_at AS restricted_at
       FROM user_restrictions r JOIN users u ON u.id = r.restricted_user_id
       WHERE r.user_id = :me ORDER BY r.id DESC`,
      { me: me.id },
    );
  }

  async isRestricted(me: AuthUser, userId: number) {
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM user_restrictions
       WHERE (user_id = :me AND restricted_user_id = :u)
          OR (user_id = :u AND restricted_user_id = :me)`,
      { me: me.id, u: userId });
    return Number(rows[0]?.c ?? 0) > 0;
  }

  async reportUser(me: AuthUser, targetUserId: number, reason: string, details?: string) {
    await this.oracle.execute(
      `INSERT INTO user_reports (id, reporter_id, target_type, target_id, reason, details, status, created_at)
       VALUES (user_reports_seq.NEXTVAL, :reporter, 'USER', :target, :reason, :details, 'OPEN', SYSTIMESTAMP)`,
      { reporter: me.id, target: targetUserId, reason, details: details ?? null },
    );
    return { reported: true };
  }

  // ---------- friend lists (favorites / close friends / acquaintances) ----------
  private static readonly FRIEND_LISTS = new Set(['FRIEND', 'FAVORITE', 'CLOSE_FRIEND', 'ACQUAINTANCE']);

  async setFriendList(me: AuthUser, friendId: number, list: string) {
    const l = String(list).toUpperCase();
    if (!FriendsService.FRIEND_LISTS.has(l)) {
      throw new BadRequestException('Invalid friend list');
    }
    const n = await this.oracle.execute(
      `UPDATE friendships SET friend_list = :l
       WHERE user_id = :me AND friend_id = :f AND status = 'ACCEPTED' AND deleted_at IS NULL`,
      { l, me: me.id, f: friendId });
    if (n === 0) throw new NotFoundException('Friend not found');
    return { friendId, friendList: l };
  }

  // ---------- snooze ----------
  async snooze(me: AuthUser, userId: number, days = 30) {
    const d = Math.min(Math.max(days, 1), 365);
    await this.oracle.execute(
      `MERGE INTO snoozed_users s
       USING (SELECT :me AS user_id, :them AS snoozed_user_id FROM dual) x
       ON (s.user_id = x.user_id AND s.snoozed_user_id = x.snoozed_user_id)
       WHEN MATCHED THEN UPDATE SET s.until_at = SYSTIMESTAMP + NUMTODSINTERVAL(:d, 'DAY')
       WHEN NOT MATCHED THEN INSERT (id, user_id, snoozed_user_id, until_at, created_at)
            VALUES (snoozed_users_seq.NEXTVAL, :me, :them,
                    SYSTIMESTAMP + NUMTODSINTERVAL(:d, 'DAY'), SYSTIMESTAMP)`,
      { me: me.id, them: userId, d });
    return { snoozed: true, days: d };
  }

  async unsnooze(me: AuthUser, userId: number) {
    await this.oracle.execute(
      `DELETE FROM snoozed_users WHERE user_id = :me AND snoozed_user_id = :u`,
      { me: me.id, u: userId });
    return { snoozed: false };
  }

  async listSnoozed(me: AuthUser) {
    return this.oracle.query(
      `SELECT s.snoozed_user_id AS userId, s.until_at AS untilAt,
              u.username, u.display_name, u.avatar_url
       FROM snoozed_users s JOIN users u ON u.id = s.snoozed_user_id
       WHERE s.user_id = :me AND s.until_at > SYSTIMESTAMP AND u.deleted_at IS NULL
       ORDER BY s.until_at DESC`, { me: me.id });
  }
}
