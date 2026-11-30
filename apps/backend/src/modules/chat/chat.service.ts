import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AddMembersDto,
  CreateConversationDto,
  EditMessageDto,
  SendMessageDto,
  UpdateConversationDto,
} from './dto/chat.dto';

const MSG_SELECT = `
  SELECT m.id, m.conversation_id, m.sender_id, m.msg_type, m.content, m.media_id,
         m.reply_to_id, m.forwarded_from_id, m.location_lat, m.location_lng, m.location_name,
         m.is_edited, m.is_deleted, m.deleted_for_everyone, m.pinned, m.pinned_at, m.created_at,
         m.edited_at, m.expires_at, m.thread_root_id, m.client_msg_id, m.is_silent,
         m.is_announcement, m.contact_user_id, m.ref_type, m.ref_id, m.poll_id,
         u.username AS sender_username, u.display_name AS sender_name, u.avatar_url AS sender_avatar,
         u.is_online AS sender_online, u.is_verified AS sender_verified,
         rm.content AS reply_content, rm.sender_id AS reply_sender_id,
         ru.display_name AS reply_sender_name
  FROM messages m
  LEFT JOIN users u ON u.id = m.sender_id
  LEFT JOIN messages rm ON rm.id = m.reply_to_id
  LEFT JOIN users ru ON ru.id = rm.sender_id`;

@Injectable()
export class ChatService {
  constructor(
    private readonly oracle: OracleService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- conversations ----------

  async listConversations(me: AuthUser) {
    return this.oracle.query(
      `SELECT c.id, c.type, c.title, c.avatar_url, c.description, c.disappearing_seconds,
              c.last_message_id, c.updated_at,
              (SELECT COUNT(*) FROM conversation_members cm2
                WHERE cm2.conversation_id = c.id AND cm2.user_id = :me
                  AND cm2.left_at IS NULL AND cm2.deleted_at IS NULL) AS my_membership,
              lm.id AS last_msg_id, lm.msg_type AS last_msg_type,
              SUBSTR(lm.content, 1, 120) AS last_msg_preview,
              lm.created_at AS last_msg_at, lm.sender_id AS last_msg_sender,
              lu.display_name AS last_msg_sender_name,
              ou.id AS other_user_id, ou.display_name AS other_name,
              ou.username AS other_username, ou.avatar_url AS other_avatar_url,
              ou.is_online AS other_online, ou.is_verified AS other_verified,
              (SELECT COUNT(*) FROM messages um
                WHERE um.conversation_id = c.id
                  AND um.id > NVL(cm.last_read_message_id, 0)
                  AND um.sender_id != :me
                  AND um.is_deleted = 0 AND um.deleted_for_everyone = 0) AS unread_count
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = :me
         AND cm.left_at IS NULL AND cm.deleted_at IS NULL
       LEFT JOIN messages lm ON lm.id = c.last_message_id
       LEFT JOIN users lu ON lu.id = lm.sender_id
       LEFT JOIN conversation_members ocm ON ocm.conversation_id = c.id
         AND c.type = 'DIRECT' AND ocm.user_id != :me
         AND ocm.left_at IS NULL AND ocm.deleted_at IS NULL
       LEFT JOIN users ou ON ou.id = ocm.user_id
       WHERE c.deleted_at IS NULL
       ORDER BY c.updated_at DESC NULLS LAST, c.id DESC
       FETCH FIRST 100 ROWS ONLY`,
      { me: me.id },
    );
  }

  async createConversation(me: AuthUser, dto: CreateConversationDto) {
    const type = dto.type ?? (dto.userId ? 'DIRECT' : 'GROUP');

    if (type === 'DIRECT') {
      if (!dto.userId) throw new BadRequestException('userId required for DIRECT chat');
      if (dto.userId === me.id) throw new BadRequestException('Cannot chat with yourself');
      const existing = await this.findDirectConversation(me.id, dto.userId);
      if (existing) return { id: existing, existing: true };

      // Respect the recipient's message-request privacy before creating.
      const priv = await this.oracle.query<{ message_requests_from: string }>(
        `SELECT message_requests_from FROM user_privacy WHERE user_id = :u`,
        { u: dto.userId });
      if (priv[0]?.message_requests_from === 'PRIVATE') {
        throw new ForbiddenException('This user does not accept message requests');
      }

      const id = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO conversations (id, type, created_by, created_at, updated_at)
           VALUES (conversations_seq.NEXTVAL, 'DIRECT', :me, SYSTIMESTAMP, SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { me: me.id, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        );
        const convId = r.outBinds.newId as number;
        for (const uid of [me.id, dto.userId!]) {
          await conn.execute(
            `INSERT INTO conversation_members (id, conversation_id, user_id, role, joined_at)
             VALUES (conversation_members_seq.NEXTVAL, :cid, :usr, :urole, SYSTIMESTAMP)`,
            { cid: convId, usr: uid, urole: uid === me.id ? 'OWNER' : 'MEMBER' },
          );
        }
        return convId;
      });
      await this.applyRequestState(id, me.id, dto.userId!);
      return { id, existing: false };
    }

    // GROUP / COMMUNITY
    const memberIds = [...new Set([me.id, ...(dto.memberIds ?? [])])];
    if (memberIds.length < 2) throw new BadRequestException('Group needs at least one other member');

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO conversations (id, type, title, description, created_by,
           is_group_admin_only_post, disappearing_seconds, created_at, updated_at)
         VALUES (conversations_seq.NEXTVAL, :type, :title, :descr, :me, 0, :disappear,
           SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          type, title: dto.title ?? null, descr: dto.description ?? null, me: me.id,
          disappear: dto.disappearingSeconds ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const convId = r.outBinds.newId as number;
      for (const uid of memberIds) {
        await conn.execute(
          `INSERT INTO conversation_members (id, conversation_id, user_id, role, joined_at)
           VALUES (conversation_members_seq.NEXTVAL, :cid, :usr, :urole, SYSTIMESTAMP)`,
          { cid: convId, usr: uid, urole: uid === me.id ? 'OWNER' : 'MEMBER' },
        );
      }
      return convId;
    });
    return { id, existing: false };
  }

  private async findDirectConversation(meId: number, otherId: number): Promise<number | null> {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT c.id FROM conversations c
       WHERE c.type = 'DIRECT' AND c.deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = c.id
                     AND m.user_id = :me AND m.left_at IS NULL AND m.deleted_at IS NULL)
         AND EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id = c.id
                     AND m.user_id = :other AND m.left_at IS NULL AND m.deleted_at IS NULL)
         AND (SELECT COUNT(*) FROM conversation_members m WHERE m.conversation_id = c.id
              AND m.left_at IS NULL AND m.deleted_at IS NULL) = 2
       FETCH FIRST 1 ROWS ONLY`,
      { me: meId, other: otherId },
    );
    return rows[0]?.id ?? null;
  }

  /**
   * Message requests: when a DIRECT chat is created with a non-friend, the
   * recipient's membership starts in PENDING state so the conversation is
   * routed to the requests inbox instead of the normal inbox.
   */
  private async applyRequestState(convId: number, senderId: number, recipientId: number) {
    const friends = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM friendships
       WHERE status = 'ACCEPTED' AND deleted_at IS NULL
         AND ((user_id = :a AND friend_id = :b) OR (user_id = :b AND friend_id = :a))`,
      { a: senderId, b: recipientId });
    const isFriend = Number(friends[0]?.c ?? 0) > 0;
    await this.oracle.execute(
      `UPDATE conversation_members SET request_state = :st
       WHERE conversation_id = :c AND user_id = :u`,
      { st: isFriend ? null : 'PENDING', c: convId, u: recipientId });
  }

  async getConversation(me: AuthUser, convId: number) {
    await this.assertMember(me.id, convId);
    const rows = await this.oracle.query(
      `SELECT c.*, cm.role AS my_role, cm.last_read_message_id
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = :me
         AND cm.left_at IS NULL AND cm.deleted_at IS NULL
       WHERE c.id = :id AND c.deleted_at IS NULL`,
      { me: me.id, id: convId },
    );
    if (!rows[0]) throw new NotFoundException('Conversation not found');
    return rows[0];
  }

  async listMembers(me: AuthUser, convId: number) {
    await this.assertMember(me.id, convId);
    return this.oracle.query(
      `SELECT cm.id, cm.role, cm.joined_at, cm.last_read_message_id,
              u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_online, u.last_seen_at,
              u.is_verified
       FROM conversation_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id = :cid AND cm.left_at IS NULL AND cm.deleted_at IS NULL
         AND u.deleted_at IS NULL
       ORDER BY CASE cm.role WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 ELSE 2 END, u.display_name`,
      { cid: convId },
    );
  }

  async addMembers(me: AuthUser, convId: number, dto: AddMembersDto) {
    const conv = await this.getConversation(me, convId);
    if (conv.type === 'DIRECT') throw new BadRequestException('Cannot add members to direct chat');
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can add members');
    }
    for (const uid of dto.userIds) {
      await this.oracle.execute(
        `MERGE INTO conversation_members cm
         USING (SELECT :cid AS conversation_id, :usr AS user_id FROM dual) s
         ON (cm.conversation_id = s.conversation_id AND cm.user_id = s.user_id)
         WHEN MATCHED THEN UPDATE SET cm.left_at = NULL, cm.deleted_at = NULL, cm.joined_at = SYSTIMESTAMP
         WHEN NOT MATCHED THEN INSERT (id, conversation_id, user_id, role, joined_at)
              VALUES (conversation_members_seq.NEXTVAL, :cid, :usr, 'MEMBER', SYSTIMESTAMP)`,
        { cid: convId, usr: uid },
      );
    }
    return { added: dto.userIds.length };
  }

  async removeMember(me: AuthUser, convId: number, userId: number) {
    const conv = await this.getConversation(me, convId);
    const isSelf = userId === me.id;
    const isAdmin = conv.my_role === 'OWNER' || conv.my_role === 'ADMIN';
    if (!isSelf && !isAdmin) throw new ForbiddenException('Not allowed');
    if (conv.my_role === 'ADMIN' && conv.type !== 'DIRECT') {
      // admins cannot remove owner
      const target = await this.oracle.query<{ role: string }>(
        `SELECT role FROM conversation_members WHERE conversation_id = :c AND user_id = :u`,
        { c: convId, u: userId },
      );
      if (target[0]?.role === 'OWNER') throw new ForbiddenException('Cannot remove owner');
    }
    await this.oracle.execute(
      `UPDATE conversation_members SET left_at = SYSTIMESTAMP
       WHERE conversation_id = :c AND user_id = :u`,
      { c: convId, u: userId },
    );
    return { removed: true };
  }

  async updateConversation(me: AuthUser, convId: number, dto: UpdateConversationDto) {
    const conv = await this.getConversation(me, convId);
    if (conv.type === 'DIRECT') throw new BadRequestException('Cannot edit direct chat');
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can edit group settings');
    }
    const fields: string[] = [];
    const binds: Record<string, unknown> = { id: convId };
    if (dto.title !== undefined) { fields.push('title = :title'); binds.title = dto.title; }
    if (dto.description !== undefined) { fields.push('description = :descr'); binds.descr = dto.description; }
    if (dto.disappearingSeconds !== undefined) {
      fields.push('disappearing_seconds = :disappear');
      binds.disappear = dto.disappearingSeconds || null;
    }
    if (dto.avatarUrl !== undefined) { fields.push('avatar_url = :avatar'); binds.avatar = dto.avatarUrl || null; }
    if (dto.requireApproval !== undefined) {
      fields.push('require_approval = :reqAppr'); binds.reqAppr = dto.requireApproval ? 1 : 0;
    }
    if (fields.length) {
      fields.push('updated_at = SYSTIMESTAMP');
      await this.oracle.execute(`UPDATE conversations SET ${fields.join(', ')} WHERE id = :id`, binds);
    }
    return this.getConversation(me, convId);
  }

  // ---------- messages ----------

  async sendMessage(me: AuthUser, convId: number, dto: SendMessageDto) {
    const conv = await this.getConversation(me, convId);
    if (conv.type === 'DIRECT') {
      const other = await this.oracle.query<{ user_id: number }>(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = :c AND user_id != :me AND left_at IS NULL AND deleted_at IS NULL
         FETCH FIRST 1 ROWS ONLY`,
        { c: convId, me: me.id });
      const otherId = other[0]?.user_id;
      if (otherId) {
        const blocked = await this.oracle.query<{ c: number }>(
          `SELECT COUNT(*) AS c FROM blocked_users
           WHERE (user_id = :a AND blocked_user_id = :b)
              OR (user_id = :b AND blocked_user_id = :a)`,
          { a: me.id, b: otherId });
        if (Number(blocked[0]?.c ?? 0) > 0) {
          throw new ForbiddenException('Cannot send messages to this user');
        }
        // Restrict: a user I restricted cannot send me messages.
        const restricted = await this.oracle.query<{ c: number }>(
          `SELECT COUNT(*) AS c FROM user_restrictions
           WHERE user_id = :restrictor AND restricted_user_id = :sender`,
          { restrictor: otherId, sender: me.id });
        if (Number(restricted[0]?.c ?? 0) > 0) {
          throw new ForbiddenException('This user has restricted you');
        }
        // Message requests: the recipient must accept before replying; a new
        // message from the sender re-opens a previously declined request.
        const states = await this.oracle.query<{
          user_id: number; request_state: string | null; request_spam: number;
        }>(
          `SELECT user_id, request_state, request_spam FROM conversation_members
           WHERE conversation_id = :c AND left_at IS NULL AND deleted_at IS NULL`,
          { c: convId });
        const mine = states.find((s) => Number(s.user_id) === me.id);
        const theirs = states.find((s) => Number(s.user_id) !== me.id);
        if (mine?.request_state === 'PENDING') {
          throw new ForbiddenException('Accept the message request before replying');
        }
        if (theirs?.request_state === 'DECLINED') {
          await this.oracle.execute(
            `UPDATE conversation_members SET request_state = 'PENDING', request_spam = 0
             WHERE conversation_id = :c AND user_id = :u`,
            { c: convId, u: theirs.user_id });
        }
      }
    }
    if (conv.is_group_admin_only_post === 1 && conv.type !== 'DIRECT') {
      if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
        throw new ForbiddenException('Only admins can post in this group');
      }
    }

    // Disappearing messages: per-member override wins over the conversation default.
    const myDisappear = await this.oracle.query<{ disappearing_seconds: number | null }>(
      `SELECT disappearing_seconds FROM conversation_members
       WHERE conversation_id = :c AND user_id = :me`,
      { c: convId, me: me.id });
    const disappearSec = myDisappear[0]?.disappearing_seconds ?? conv.disappearing_seconds ?? null;

    const msgType = dto.msgType ?? 'TEXT';
    if (msgType === 'TEXT' && !dto.content?.trim()) {
      throw new BadRequestException('Message content required');
    }
    if ((msgType === 'POLL' || msgType === 'QUIZ') && (!dto.pollOptions || dto.pollOptions.length < 2)) {
      throw new BadRequestException('Polls need at least 2 options');
    }

    // Offline-queue dedupe: a retried send with the same clientMsgId returns the original.
    if (dto.clientMsgId) {
      const dup = await this.oracle.query<{ id: number }>(
        `SELECT id FROM messages WHERE conversation_id = :c AND sender_id = :s AND client_msg_id = :cmid`,
        { c: convId, s: me.id, cmid: dto.clientMsgId },
      );
      if (dup[0]) return this.getMessageForUser(me, dup[0].id);
    }

    // Thread replies must point at a message in the same conversation.
    if (dto.threadRootId) {
      const root = await this.oracle.query<{ conversation_id: number }>(
        `SELECT conversation_id FROM messages WHERE id = :id AND is_deleted = 0`,
        { id: dto.threadRootId },
      );
      if (!root[0] || root[0].conversation_id !== convId) {
        throw new BadRequestException('Invalid thread root');
      }
    }

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO messages (id, conversation_id, sender_id, msg_type, content, media_id,
           reply_to_id, location_lat, location_lng, location_name, expires_at, created_at,
           thread_root_id, client_msg_id, is_silent, contact_user_id, ref_type, ref_id)
         VALUES (messages_seq.NEXTVAL, :cid, :sender, :mtype, :content, :media,
           :reply, :lat, :lng, :locName,
           CASE WHEN :disappear IS NOT NULL AND :disappear > 0
                THEN SYSTIMESTAMP + NUMTODSINTERVAL(:disappear, 'SECOND') ELSE NULL END,
           SYSTIMESTAMP, :thread, :cmid, :silent, :contact, :reftype, :refid)
         RETURNING id INTO :newId`,
        {
          cid: convId, sender: me.id, mtype: msgType,
          content: dto.content ?? null, media: dto.mediaId ?? null,
          reply: dto.replyToId ?? null,
          lat: dto.locationLat ?? null, lng: dto.locationLng ?? null,
          locName: dto.locationName ?? null,
          disappear: disappearSec,
          thread: dto.threadRootId ?? null,
          cmid: dto.clientMsgId ?? null,
          silent: dto.silent ? 1 : 0,
          contact: dto.contactUserId ?? null,
          reftype: dto.refType ?? null,
          refid: dto.refId ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const msgId = r.outBinds.newId as number;

      // Poll / quiz payload
      if ((msgType === 'POLL' || msgType === 'QUIZ') && dto.pollOptions?.length) {
        const pr = await conn.execute(
          `INSERT INTO polls (id, message_id, question, allow_multiple, is_quiz, correct_option_id, created_at)
           VALUES (polls_seq.NEXTVAL, :mid, :q, :multi, :quiz, NULL, SYSTIMESTAMP)
           RETURNING id INTO :pid`,
          {
            mid: msgId, q: dto.pollQuestion ?? dto.content ?? 'Poll',
            multi: dto.allowMultiple ? 1 : 0, quiz: msgType === 'QUIZ' ? 1 : 0,
            pid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          },
        );
        const pollId = pr.outBinds.pid as number;
        for (let i = 0; i < dto.pollOptions.length; i++) {
          const opt = await conn.execute(
            `INSERT INTO poll_options (id, poll_id, text, sort_order)
             VALUES (poll_options_seq.NEXTVAL, :pid, :txt, :ord) RETURNING id INTO :oid`,
            { pid: pollId, txt: dto.pollOptions[i].text, ord: i,
              oid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
          );
          if (dto.correctOptionIndex === i) {
            await conn.execute(`UPDATE polls SET correct_option_id = :oid WHERE id = :pid`,
              { oid: opt.outBinds.oid as number, pid: pollId });
          }
        }
        await conn.execute(`UPDATE messages SET poll_id = :pid WHERE id = :mid`,
          { pid: pollId, mid: msgId });
      }

      await conn.execute(
        `UPDATE conversations SET last_message_id = :mid, updated_at = SYSTIMESTAMP WHERE id = :cid`,
        { mid: msgId, cid: convId },
      );
      return msgId;
    });

    const message = await this.getMessage(id);
    this.realtime.emitToConversation(convId, 'message:new', message);
    if (!dto.silent) await this.notifyMembers(convId, me.id, message);
    await this.businessAutoReply(convId, me.id, message);
    return message;
  }

  /**
   * Business auto-reply: in a DIRECT conversation where the other member owns a
   * business with chat auto-reply enabled, send the away message during away
   * hours, or the welcome message on the customer's first message.
   */
  private async businessAutoReply(convId: number, senderId: number, message: Record<string, any>) {
    try {
      const conv = await this.oracle.query<{ type: string }>(
        `SELECT type FROM conversations WHERE id = :cid`, { cid: convId });
      if (conv[0]?.type !== 'DIRECT') return;
      const other = await this.oracle.query<{ user_id: number }>(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = :cid AND user_id != :me AND left_at IS NULL
         FETCH FIRST 1 ROWS ONLY`, { cid: convId, me: senderId });
      const bizOwner = other[0]?.user_id;
      if (!bizOwner) return;
      const biz = await this.oracle.query<{ business_id: number; welcome: string | null;
        away: string | null; afrom: string | null; ato: string | null; auto: number }>(
        `SELECT b.id AS business_id, s.welcome_message AS welcome, s.away_message AS away,
                s.away_from AS afrom, s.away_to AS ato, s.auto_reply_enabled AS auto
         FROM businesses b JOIN business_chat_settings s ON s.business_id = b.id
         WHERE b.owner_id = :o AND b.status = 'ACTIVE' AND b.deleted_at IS NULL
           AND s.auto_reply_enabled = 1
         FETCH FIRST 1 ROWS ONLY`, { o: bizOwner });
      const b = biz[0];
      if (!b) return;
      // Away hours (HH24:MI, Asia/Dhaka wall clock approximation via server time).
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const isAway = b.afrom && b.ato && b.away
        ? (b.afrom <= b.ato ? hhmm >= b.afrom && hhmm <= b.ato : hhmm >= b.afrom || hhmm <= b.ato)
        : false;
      let replyText: string | null = null;
      if (isAway) replyText = b.away;
      else if (b.welcome) {
        // Welcome only on the customer's first message in this conversation.
        const cnt = await this.oracle.query<{ c: number }>(
          `SELECT COUNT(*) AS c FROM messages WHERE conversation_id = :cid AND sender_id = :s`,
          { cid: convId, s: senderId });
        if (Number(cnt[0]?.c ?? 0) === 1) replyText = b.welcome;
      }
      if (!replyText) return;
      // Insert as a business-owner message without re-triggering auto-reply.
      const mid = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO messages (id, conversation_id, sender_id, msg_type, content, created_at)
           VALUES (messages_seq.NEXTVAL, :cid, :sender, 'TEXT', :content, SYSTIMESTAMP)
           RETURNING id INTO :mid`,
          { cid: convId, sender: bizOwner, content: replyText,
            mid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
        const mid = r.outBinds.mid as number;
        await conn.execute(
          `UPDATE conversations SET last_message_id = :mid, updated_at = SYSTIMESTAMP WHERE id = :cid`,
          { mid, cid: convId });
        return mid;
      });
      const full = await this.getMessage(mid);
      this.realtime.emitToConversation(convId, 'message:new', full);
    } catch (e) {
      // Auto-reply must never break message sending.
      console.warn('businessAutoReply failed', (e as Error).message);
    }
  }

  /**
   * In-app notification for a new message, honoring per-member notify_mode
   * (ALL / MENTIONS / NONE) and muted chats.
   */
  private async notifyMembers(convId: number, senderId: number, message: Record<string, any>) {
    const members = await this.oracle.query<{
      user_id: number; notify_mode: string; is_muted: number; muted_until: Date | null;
    }>(
      `SELECT user_id, notify_mode, is_muted, muted_until FROM conversation_members
       WHERE conversation_id = :c AND user_id != :s AND left_at IS NULL AND deleted_at IS NULL`,
      { c: convId, s: senderId },
    );
    if (!members.length) return;
    const sender = await this.oracle.query<{ display_name: string }>(
      `SELECT display_name FROM users WHERE id = :s`, { s: senderId });
    const senderName = sender[0]?.display_name ?? 'Someone';
    const preview = String(message.content ?? `[${message.msg_type}]`).slice(0, 120);
    const content = String(message.content ?? '');

    // Real mention parsing: @username tokens that match a conversation member.
    // Mentions notify regardless of notify_mode (ALL/MENTIONS/NONE); mute still applies.
    const memberIds = members.map((m) => Number(m.user_id));
    const idBinds: Record<string, number> = {};
    const idPlaceholders = memberIds.map((id, i) => {
      idBinds[`mid${i}`] = id;
      return `:mid${i}`;
    }).join(',');
    const userRows = await this.oracle.query<{ id: number; username: string | null }>(
      `SELECT id, username FROM users WHERE id IN (${idPlaceholders})`,
      idBinds,
    );
    const mentionedIds = new Set<number>();
    if (content.includes('@')) {
      const unameToId = new Map<string, number>();
      for (const u of userRows) {
        if (u.username) unameToId.set(u.username.toLowerCase(), Number(u.id));
      }
      for (const match of content.matchAll(/@([A-Za-z0-9_.]{2,50})/g)) {
        const uid = unameToId.get(match[1].toLowerCase());
        if (uid) mentionedIds.add(uid);
      }
    }

    for (const m of members) {
      const uid = Number(m.user_id);
      if (Number(m.is_muted) === 1) {
        if (m.muted_until && new Date(m.muted_until) > new Date()) continue;
        if (!m.muted_until) continue; // indefinite mute
      }
      if (mentionedIds.has(uid)) {
        await this.notifications.create(
          uid, 'CHAT_MENTION', `${senderName} mentioned you`, preview,
          `/chat?c=${convId}`,
        );
        continue;
      }
      if (m.notify_mode === 'NONE' || m.notify_mode === 'MENTIONS') continue;
      await this.notifications.create(
        uid, 'CHAT_MESSAGE', `${senderName}`, preview,
        `/chat?c=${convId}`,
      );
    }
  }

  async listMessages(me: AuthUser, convId: number, beforeId?: number, limit = 50) {
    await this.assertMember(me.id, convId);
    const lim = Math.min(Math.max(limit, 1), 100);
    return this.oracle.query(
      `${MSG_SELECT}
       WHERE m.conversation_id = :cid
         AND m.is_deleted = 0 AND m.deleted_for_everyone = 0
         AND (m.expires_at IS NULL OR m.expires_at > SYSTIMESTAMP)
         AND m.id NOT IN (SELECT message_id FROM message_deletions WHERE user_id = :me)
         ${beforeId ? 'AND m.id < :before' : ''}
       ORDER BY m.id DESC
       FETCH FIRST :lim ROWS ONLY`,
      beforeId ? { cid: convId, me: me.id, before: beforeId, lim } : { cid: convId, me: me.id, lim },
    );
  }

  async searchMessages(me: AuthUser, convId: number, q: string) {
    await this.assertMember(me.id, convId);
    return this.oracle.query(
      `${MSG_SELECT}
       WHERE m.conversation_id = :cid AND m.is_deleted = 0 AND m.deleted_for_everyone = 0
         AND UPPER(m.content) LIKE UPPER(:q)
       ORDER BY m.id DESC FETCH FIRST 50 ROWS ONLY`,
      { cid: convId, me: me.id, q: `%${q}%` },
    );
  }

  async getMessage(id: number) {
    const rows = await this.oracle.query(
      `${MSG_SELECT} WHERE m.id = :id`,
      { id },
    );
    return rows[0];
  }

  async editMessage(me: AuthUser, messageId: number, dto: EditMessageDto) {
    const msg = await this.getOwnedMessage(me, messageId);
    if (msg.msg_type !== 'TEXT') throw new BadRequestException('Only text messages can be edited');
    await this.oracle.execute(
      `UPDATE messages SET content = :content, is_edited = 1, edited_at = SYSTIMESTAMP WHERE id = :id`,
      { content: dto.content, id: messageId },
    );
    const updated = await this.getMessage(messageId);
    this.realtime.emitToConversation(msg.conversation_id, 'message:edited', updated);
    return updated;
  }

  /** Delete for me only (soft, per-user) */
  async deleteForMe(me: AuthUser, messageId: number) {
    const msg = await this.getMessageForUser(me, messageId);
    await this.oracle.execute(
      `MERGE INTO message_deletions md
       USING (SELECT :mid AS message_id, :usr AS user_id FROM dual) s
       ON (md.message_id = s.message_id AND md.user_id = s.user_id)
       WHEN NOT MATCHED THEN INSERT (id, message_id, user_id, created_at)
            VALUES (message_deletions_seq.NEXTVAL, :mid, :usr, SYSTIMESTAMP)`,
      { mid: messageId, usr: me.id },
    );
    return { deleted: true };
  }

  /** Recall / delete for everyone */
  async recallMessage(me: AuthUser, messageId: number) {
    const msg = await this.getOwnedMessage(me, messageId);
    await this.oracle.execute(
      `UPDATE messages SET is_deleted = 1, deleted_for_everyone = 1, content = NULL WHERE id = :id`,
      { id: messageId },
    );
    this.realtime.emitToConversation(msg.conversation_id, 'message:deleted', { id: messageId });
    return { recalled: true };
  }

  async react(me: AuthUser, messageId: number, emoji: string) {
    await this.getMessageForUser(me, messageId);
    await this.oracle.execute(
      `MERGE INTO message_reactions r
       USING (SELECT :mid AS message_id, :usr AS user_id, :emoji AS emoji FROM dual) s
       ON (r.message_id = s.message_id AND r.user_id = s.user_id AND r.emoji = s.emoji)
       WHEN NOT MATCHED THEN INSERT (id, message_id, user_id, emoji, created_at)
            VALUES (message_reactions_seq.NEXTVAL, :mid, :usr, :emoji, SYSTIMESTAMP)`,
      { mid: messageId, usr: me.id, emoji },
    );
    const reactions = await this.listReactions(messageId);
    const full = await this.getMessage(messageId);
    this.realtime.emitToConversation(
      full.conversation_id as number,
      'message:reaction',
      { messageId, reactions },
    );
    return reactions;
  }

  async unreact(me: AuthUser, messageId: number, emoji: string) {
    await this.oracle.execute(
      `DELETE FROM message_reactions WHERE message_id = :mid AND user_id = :usr AND emoji = :emoji`,
      { mid: messageId, usr: me.id, emoji },
    );
    return this.listReactions(messageId);
  }

  async listReactions(messageId: number) {
    return this.oracle.query(
      `SELECT emoji, COUNT(*) AS count,
              LISTAGG(u.display_name, ', ') WITHIN GROUP (ORDER BY r.created_at) AS users
       FROM message_reactions r JOIN users u ON u.id = r.user_id
       WHERE r.message_id = :mid
       GROUP BY emoji`,
      { mid: messageId },
    );
  }

  async listConversationReactions(convId: number, meId: number) {
    return this.oracle.query(
      `SELECT r.message_id AS message_id, r.emoji AS emoji, COUNT(*) AS count,
              MAX(CASE WHEN r.user_id = :me THEN 1 ELSE 0 END) AS mine,
              LISTAGG(u.display_name, ', ') WITHIN GROUP (ORDER BY r.created_at) AS users
       FROM message_reactions r
       JOIN users u ON u.id = r.user_id
       JOIN messages m ON m.id = r.message_id
       WHERE m.conversation_id = :cid
       GROUP BY r.message_id, r.emoji`,
      { cid: convId, me: meId },
    );
  }

  async togglePin(me: AuthUser, messageId: number) {
    const msg = await this.getMessageForUser(me, messageId);
    const conv = await this.getConversation(me, msg.conversation_id);
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN' && conv.type !== 'DIRECT') {
      throw new ForbiddenException('Only admins can pin messages');
    }
    const rows = await this.oracle.query<{ pinned: number }>(
      `SELECT pinned FROM messages WHERE id = :id`,
      { id: messageId },
    );
    const newPinned = rows[0].pinned === 1 ? 0 : 1;
    await this.oracle.execute(
      `UPDATE messages SET pinned = :p, pinned_at = CASE WHEN :p = 1 THEN SYSTIMESTAMP ELSE NULL END,
         pinned_by = CASE WHEN :p = 1 THEN :usr ELSE NULL END WHERE id = :id`,
      { p: newPinned, usr: me.id, id: messageId },
    );
    const updated = await this.getMessage(messageId);
    this.realtime.emitToConversation(msg.conversation_id, 'message:pinned', updated);
    return updated;
  }

  async listPinned(me: AuthUser, convId: number) {
    await this.assertMember(me.id, convId);
    return this.oracle.query(
      `${MSG_SELECT}
       WHERE m.conversation_id = :cid AND m.pinned = 1 AND m.is_deleted = 0
       ORDER BY m.pinned_at DESC`,
      { cid: convId },
    );
  }

  async toggleFavorite(me: AuthUser, messageId: number) {
    await this.getMessageForUser(me, messageId);
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM favorite_messages WHERE user_id = :usr AND message_id = :mid`,
      { usr: me.id, mid: messageId },
    );
    if (existing[0]) {
      await this.oracle.execute(
        `DELETE FROM favorite_messages WHERE id = :id`,
        { id: existing[0].id },
      );
      return { favorited: false };
    }
    await this.oracle.execute(
      `INSERT INTO favorite_messages (id, user_id, message_id, created_at)
       VALUES (favorite_messages_seq.NEXTVAL, :usr, :mid, SYSTIMESTAMP)`,
      { usr: me.id, mid: messageId },
    );
    return { favorited: true };
  }

  async listFavorites(me: AuthUser, limit = 50) {
    return this.oracle.query(
      `${MSG_SELECT}
       JOIN favorite_messages fm ON fm.message_id = m.id AND fm.user_id = :me
       WHERE m.is_deleted = 0 AND m.deleted_for_everyone = 0
       ORDER BY fm.id DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, lim: Math.min(limit, 100) },
    );
  }

  async forwardMessage(me: AuthUser, messageId: number, targetConvId: number) {
    const msg = await this.getMessageForUser(me, messageId);
    await this.assertMember(me.id, targetConvId);
    const newId = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO messages (id, conversation_id, sender_id, msg_type, content, media_id,
           forwarded_from_id, location_lat, location_lng, location_name, created_at)
         VALUES (messages_seq.NEXTVAL, :cid, :sender, :mtype, :content, :media, :fwd,
           :lat, :lng, :locName, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          cid: targetConvId, sender: me.id, mtype: msg.msg_type, content: msg.content,
          media: msg.media_id, fwd: messageId,
          lat: msg.location_lat, lng: msg.location_lng, locName: msg.location_name,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const id = r.outBinds.newId as number;
      await conn.execute(
        `UPDATE conversations SET last_message_id = :mid, updated_at = SYSTIMESTAMP WHERE id = :cid`,
        { mid: id, cid: targetConvId },
      );
      return id;
    });
    const full = await this.getMessage(newId);
    this.realtime.emitToConversation(targetConvId, 'message:new', full);
    return full;
  }

  async markRead(me: AuthUser, convId: number, upToMessageId?: number) {
    await this.assertMember(me.id, convId);
    // Reading a pending message request must not send a read receipt.
    const st = await this.oracle.query<{ request_state: string | null }>(
      `SELECT request_state FROM conversation_members
       WHERE conversation_id = :c AND user_id = :me`,
      { c: convId, me: me.id });
    if (st[0]?.request_state === 'PENDING') {
      return { read: false, pendingRequest: true };
    }
    let target = upToMessageId;
    if (!target) {
      const rows = await this.oracle.query<{ max_id: number }>(
        `SELECT MAX(id) AS max_id FROM messages WHERE conversation_id = :c AND is_deleted = 0`,
        { c: convId },
      );
      target = rows[0]?.max_id;
    }
    if (!target) return { read: true };
    await this.oracle.execute(
      `UPDATE conversation_members SET last_read_message_id = :mid
       WHERE conversation_id = :c AND user_id = :u`,
      { mid: target, c: convId, u: me.id },
    );
    this.realtime.emitToConversation(convId, 'message:read', { userId: me.id, upToMessageId: target });
    return { read: true };
  }

  // ---------- helpers ----------

  async assertMember(userId: number, convId: number) {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM conversation_members
       WHERE conversation_id = :c AND user_id = :u
         AND left_at IS NULL AND deleted_at IS NULL`,
      { c: convId, u: userId },
    );
    if (!rows[0]) throw new ForbiddenException('Not a member of this conversation');
  }

  private async getOwnedMessage(me: AuthUser, messageId: number) {
    const msg = await this.getMessageForUser(me, messageId);
    if (msg.sender_id !== me.id) throw new ForbiddenException('Not your message');
    return msg;
  }

  async getMessageForUser(me: AuthUser, messageId: number) {
    const rows = await this.oracle.query<Record<string, any>>(
      `${MSG_SELECT}
       WHERE m.id = :id AND m.is_deleted = 0 AND m.deleted_for_everyone = 0`,
      { id: messageId },
    );
    const msg = rows[0];
    if (!msg) throw new NotFoundException('Message not found');
    await this.assertMember(me.id, msg.conversation_id as number);
    return msg;
  }
}
