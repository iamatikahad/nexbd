import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { ChatService } from './chat.service';
import {
  BusinessChatSettingsDto,
  FolderDto,
  ScheduleMessageDto,
  SendMessageDto,
  UpdateMemberPrefsDto,
  VoteDto,
} from './dto/chat.dto';

@Injectable()
export class ChatAdvancedService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatAdvancedService.name);
  private sweepTimer?: NodeJS.Timeout;

  constructor(
    private readonly oracle: OracleService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly chat: ChatService,
  ) {}

  onModuleInit() {
    // Deliver due scheduled messages every 30s. unref() so tests can exit.
    this.sweepTimer = setInterval(() => this.sweepScheduled().catch((e) =>
      this.logger.warn(`scheduled sweep failed: ${e.message}`)), 30_000);
    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  // ============================================================
  // Per-member chat preferences (pin / archive / mute / wallpaper / notify)
  // ============================================================
  async updateMemberPrefs(me: AuthUser, convId: number, dto: UpdateMemberPrefsDto) {
    await this.chat.assertMember(me.id, convId);
    const fields: string[] = [];
    const binds: Record<string, unknown> = { cid: convId, u: me.id };
    const boolMap: Record<string, string> = {
      isPinned: 'is_pinned', isArchived: 'is_archived', isMuted: 'is_muted',
      isFavorite: 'is_favorite',
    };
    for (const [key, col] of Object.entries(boolMap)) {
      const v = (dto as Record<string, unknown>)[key];
      if (v !== undefined) { fields.push(`${col} = :${key}`); binds[key] = v ? 1 : 0; }
    }
    if (dto.mutedUntil !== undefined) {
      fields.push('muted_until = :mutedUntil');
      binds.mutedUntil = dto.mutedUntil ? new Date(dto.mutedUntil) : null;
    }
    if (dto.wallpaper !== undefined) { fields.push('wallpaper = :wallpaper'); binds.wallpaper = dto.wallpaper || null; }
    if (dto.notifyMode !== undefined) { fields.push('notify_mode = :notifyMode'); binds.notifyMode = dto.notifyMode; }
    if (dto.nickname !== undefined) { fields.push('nickname = :nickname'); binds.nickname = dto.nickname || null; }
    if (dto.quickEmoji !== undefined) { fields.push('quick_emoji = :quickEmoji'); binds.quickEmoji = dto.quickEmoji || null; }
    if (dto.disappearingSeconds !== undefined) {
      fields.push('disappearing_seconds = :disappearSec');
      binds.disappearSec = dto.disappearingSeconds && dto.disappearingSeconds > 0
        ? Math.floor(dto.disappearingSeconds) : null;
    }
    if (!fields.length) return { updated: false };
    await this.oracle.execute(
      `UPDATE conversation_members SET ${fields.join(', ')}
       WHERE conversation_id = :cid AND user_id = :u`, binds);
    return { updated: true };
  }

  /** Conversation list with member prefs + folder info. */
  async listConversationsAdvanced(me: AuthUser) {
    const convs = await this.chat.listConversations(me);
    const prefs = await this.oracle.query<Record<string, unknown>>(
      `SELECT conversation_id AS convId, is_pinned AS isPinned, is_archived AS isArchived,
              is_muted AS isMuted, is_favorite AS isFavorite, muted_until AS mutedUntil,
              wallpaper, notify_mode AS notifyMode, role AS myRole,
              nickname, quick_emoji AS quickEmoji,
              request_state AS requestState, request_spam AS requestSpam,
              disappearing_seconds AS disappearingSeconds
       FROM conversation_members
       WHERE user_id = :me AND left_at IS NULL AND deleted_at IS NULL`,
      { me: me.id });
    const byConv = new Map(prefs.map((p) => [Number(p.convid), p]));
    const folders = await this.listFolders(me);
    const folderOf = new Map<number, number>();
    for (const f of folders as Array<{ id: number; conversationIds?: number[] }>) {
      for (const cid of f.conversationIds ?? []) folderOf.set(cid, f.id);
    }
    // Marketplace flag: DIRECT chats whose other member is an active seller or
    // owns an active business surface under the Marketplace rail view.
    const mktRows = await this.oracle.query<{ muid: number }>(
      `SELECT user_id AS muid FROM sellers
        WHERE status = 'ACTIVE' AND deleted_at IS NULL
       UNION
       SELECT owner_id AS muid FROM businesses
        WHERE status = 'ACTIVE' AND deleted_at IS NULL`);
    const marketplaceUsers = new Set(mktRows.map((r) => Number(r.muid)));
    return (convs as Array<Record<string, unknown>>).map((c) => {
      const p = byConv.get(Number(c.id));
      const otherId = c.other_user_id == null ? null : Number(c.other_user_id);
      return {
        ...c,
        isPinned: Number(p?.ispinned ?? 0),
        isArchived: Number(p?.isarchived ?? 0),
        isMuted: Number(p?.ismuted ?? 0),
        isFavorite: Number(p?.isfavorite ?? 0),
        mutedUntil: p?.muteduntil ?? null,
        wallpaper: p?.wallpaper ?? null,
        notifyMode: p?.notifymode ?? 'ALL',
        myRole: p?.myrole ?? c.my_role ?? null,
        nickname: p?.nickname ?? null,
        quickEmoji: p?.quickemoji ?? null,
        requestState: (p?.requeststate as string | null) ?? null,
        requestSpam: Number(p?.requestspam ?? 0),
        disappearingSeconds: p?.disappearingseconds == null ? null : Number(p.disappearingseconds),
        isMarketplace: c.type === 'DIRECT' && otherId != null && marketplaceUsers.has(otherId) ? 1 : 0,
        folderId: folderOf.get(Number(c.id)) ?? null,
      };
    });
  }

  // ============================================================
  // Chat folders
  // ============================================================
  async listFolders(me: AuthUser) {
    const folders = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, name, sort_order AS sortOrder, created_at AS createdAt
       FROM chat_folders WHERE user_id = :me AND deleted_at IS NULL ORDER BY sort_order, name`,
      { me: me.id });
    const members = await this.oracle.query<{ folder_id: number; conversation_id: number }>(
      `SELECT fm.folder_id, fm.conversation_id FROM chat_folder_members fm
       JOIN chat_folders f ON f.id = fm.folder_id AND f.deleted_at IS NULL
       WHERE fm.user_id = :me`, { me: me.id });
    return (folders as Array<Record<string, unknown>>).map((f) => ({
      id: f.id, name: f.name, sortOrder: Number(f.sortorder ?? f.sortOrder ?? 0),
      createdAt: f.createdat ?? f.createdAt ?? null,
      conversationIds: members.filter((m) => Number(m.folder_id) === Number(f.id))
        .map((m) => Number(m.conversation_id)),
    }));
  }

  async createFolder(me: AuthUser, dto: FolderDto) {
    const name = dto.name.trim();
    // uq_chat_folders(user_id,name) counts soft-deleted rows, so reuse the
    // existing row (reactivating it) instead of inserting a duplicate.
    const existing = await this.oracle.query<{ id: number; deleted_at: unknown }>(
      `SELECT id, deleted_at FROM chat_folders WHERE user_id = :me AND name = :name`,
      { me: me.id, name });
    const ex = existing[0];
    if (ex && !ex.deleted_at) throw new ConflictException('Folder name already exists');
    const id = await this.oracle.transaction(async (conn) => {
      let fid: number;
      if (ex) {
        await conn.execute(
          `UPDATE chat_folders SET deleted_at = NULL, sort_order =
             (SELECT NVL(MAX(sort_order),0)+1 FROM chat_folders
              WHERE user_id = :me AND deleted_at IS NULL) WHERE id = :fid`,
          { me: me.id, fid: ex.id });
        fid = Number(ex.id);
      } else {
        const r = await conn.execute(
          `INSERT INTO chat_folders (id, user_id, name, sort_order, created_at)
           VALUES (chat_folders_seq.NEXTVAL, :me, :name,
             (SELECT NVL(MAX(sort_order),0)+1 FROM chat_folders WHERE user_id = :me), SYSTIMESTAMP)
           RETURNING id INTO :fid`,
          { me: me.id, name,
            fid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
        fid = r.outBinds.fid as number;
      }
      await conn.execute(
        `DELETE FROM chat_folder_members WHERE folder_id = :fid AND user_id = :me`,
        { fid, me: me.id });
      for (const cid of dto.conversationIds ?? []) {
        await this.chat.assertMember(me.id, cid);
        await conn.execute(
          `INSERT INTO chat_folder_members (folder_id, user_id, conversation_id, created_at)
           VALUES (:fid, :me, :cid, SYSTIMESTAMP)`,
          { fid, me: me.id, cid });
      }
      return fid;
    });
    return { id };
  }

  async deleteFolder(me: AuthUser, folderId: number) {
    const n = await this.oracle.execute(
      `UPDATE chat_folders SET deleted_at = SYSTIMESTAMP WHERE id = :id AND user_id = :me`,
      { id: folderId, me: me.id });
    if (!n) throw new NotFoundException('Folder not found');
    return { deleted: true };
  }

  async setFolderConversations(me: AuthUser, folderId: number, conversationIds: number[]) {
    const own = await this.oracle.query<{ id: number }>(
      `SELECT id FROM chat_folders WHERE id = :id AND user_id = :me AND deleted_at IS NULL`,
      { id: folderId, me: me.id });
    if (!own[0]) throw new NotFoundException('Folder not found');
    for (const cid of conversationIds) await this.chat.assertMember(me.id, cid);
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `DELETE FROM chat_folder_members WHERE folder_id = :fid AND user_id = :me`,
        { fid: folderId, me: me.id });
      for (const cid of conversationIds) {
        await conn.execute(
          `INSERT INTO chat_folder_members (folder_id, user_id, conversation_id, created_at)
           VALUES (:fid, :me, :cid, SYSTIMESTAMP)`,
          { fid: folderId, me: me.id, cid });
      }
    });
    return { updated: true };
  }

  // ============================================================
  // Drafts
  // ============================================================
  async getDraft(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT msg_type AS msgType, content, media_id AS mediaId, updated_at AS updatedAt
       FROM message_drafts WHERE user_id = :me AND conversation_id = :cid`,
      { me: me.id, cid: convId });
    return rows[0] ?? null;
  }

  async saveDraft(me: AuthUser, convId: number, dto: SendMessageDto) {
    await this.chat.assertMember(me.id, convId);
    if (!dto.content?.trim() && !dto.mediaId) {
      return this.clearDraft(me, convId);
    }
    await this.oracle.execute(
      `MERGE INTO message_drafts d
       USING (SELECT :me AS user_id, :cid AS conversation_id FROM dual) s
       ON (d.user_id = s.user_id AND d.conversation_id = s.conversation_id)
       WHEN MATCHED THEN UPDATE SET d.msg_type = :mtype, d.content = :content,
         d.media_id = :media, d.updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (user_id, conversation_id, msg_type, content, media_id, updated_at)
         VALUES (:me, :cid, :mtype, :content, :media, SYSTIMESTAMP)`,
      { me: me.id, cid: convId, mtype: dto.msgType ?? 'TEXT',
        content: dto.content ?? null, media: dto.mediaId ?? null });
    return { saved: true };
  }

  async clearDraft(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    await this.oracle.execute(
      `DELETE FROM message_drafts WHERE user_id = :me AND conversation_id = :cid`,
      { me: me.id, cid: convId });
    return { cleared: true };
  }

  // ============================================================
  // Scheduled messages
  // ============================================================
  async scheduleMessage(me: AuthUser, convId: number, dto: ScheduleMessageDto) {
    const sendAt = new Date(dto.sendAt);
    if (isNaN(sendAt.getTime())) throw new BadRequestException('Invalid sendAt');
    if (sendAt.getTime() <= Date.now()) throw new BadRequestException('sendAt must be in the future');
    if (sendAt.getTime() > Date.now() + 365 * 24 * 3600 * 1000) {
      throw new BadRequestException('Cannot schedule more than 1 year ahead');
    }
    await this.chat.assertMember(me.id, convId);
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO scheduled_messages (id, conversation_id, sender_id, msg_type, content,
           media_id, reply_to_id, send_at, status, created_at)
         VALUES (scheduled_messages_seq.NEXTVAL, :cid, :sender, :mtype, :content,
           :media, :reply, :sendAt, 'PENDING', SYSTIMESTAMP)
         RETURNING id INTO :sid`,
        {
          cid: convId, sender: me.id, mtype: dto.msgType ?? 'TEXT',
          content: dto.content ?? null, media: dto.mediaId ?? null,
          reply: dto.replyToId ?? null, sendAt,
          sid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        });
      return r.outBinds.sid as number;
    });
    return { id, sendAt: sendAt.toISOString(), status: 'PENDING' };
  }

  async listScheduled(me: AuthUser, convId?: number) {
    const where = convId ? 'AND s.conversation_id = :cid' : '';
    const binds: Record<string, unknown> = { me: me.id };
    if (convId) { await this.chat.assertMember(me.id, convId); binds.cid = convId; }
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT s.id, s.conversation_id AS convId, s.msg_type AS msgType,
              SUBSTR(s.content,1,120) AS contentPreview, s.send_at AS sendAt,
              s.status, s.created_at AS createdAt
       FROM scheduled_messages s
       WHERE s.sender_id = :me AND s.status = 'PENDING' ${where}
       ORDER BY s.send_at`,
      binds);
    return (rows as Array<Record<string, unknown>>).map((s) => ({
      id: s.id, convId: Number(s.convid), msgType: s.msgtype,
      contentPreview: s.contentpreview, sendAt: s.sendat,
      status: s.status, createdAt: s.createdat,
    }));
  }

  async cancelScheduled(me: AuthUser, id: number) {
    const n = await this.oracle.execute(
      `UPDATE scheduled_messages SET status = 'CANCELLED'
       WHERE id = :id AND sender_id = :me AND status = 'PENDING'`,
      { id, me: me.id });
    if (!n) throw new NotFoundException('Scheduled message not found');
    return { cancelled: true };
  }

  /** Send all due scheduled messages. Called by interval and available for manual sweep. */
  async sweepScheduled() {
    const due = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, conversation_id AS convId, sender_id AS senderId, msg_type AS msgType,
              content, media_id AS mediaId, reply_to_id AS replyToId
       FROM scheduled_messages
       WHERE status = 'PENDING' AND send_at <= SYSTIMESTAMP
       FETCH FIRST 100 ROWS ONLY`);
    for (const s of due) {
      try {
        // Re-validate membership before sending.
        await this.chat.assertMember(Number(s.senderid), Number(s.convid));
        const msg = await this.chat.sendMessage(
          { id: Number(s.senderid), roles: [] } as unknown as AuthUser,
          Number(s.convid),
          {
            msgType: String(s.msgtype ?? 'TEXT'),
            content: s.content == null ? undefined : String(s.content),
            mediaId: s.mediaid == null ? undefined : Number(s.mediaid),
            replyToId: s.replytoid == null ? undefined : Number(s.replytoid),
          } as SendMessageDto,
        );
        await this.oracle.execute(
          `UPDATE scheduled_messages SET status = 'SENT', message_id = :mid WHERE id = :id`,
          { mid: (msg as { id: number }).id, id: s.id });
      } catch (e) {
        this.logger.warn(`scheduled message ${s.id} failed: ${(e as Error).message}`);
        await this.oracle.execute(
          `UPDATE scheduled_messages SET status = 'FAILED' WHERE id = :id`, { id: s.id })
          .catch(() => undefined);
      }
    }
    return { processed: due.length };
  }

  // ============================================================
  // Polls / quizzes
  // ============================================================
  async getPoll(me: AuthUser, messageId: number) {
    const msg = await this.getMessageForUserSafe(me, messageId);
    if (!msg.poll_id) throw new NotFoundException('Not a poll message');
    const poll = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, question, allow_multiple AS allowMultiple, is_quiz AS isQuiz,
              correct_option_id AS correctOptionId
       FROM polls WHERE id = :pid`, { pid: msg.poll_id });
    const p = poll[0] as Record<string, unknown> | undefined;
    if (!p) throw new NotFoundException('Poll not found');
    const options = (await this.oracle.query<Record<string, unknown>>(
      `SELECT o.id, o.text, o.sort_order AS sortOrder,
              (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id) AS votes,
              (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id AND v.user_id = :me) AS myVote
       FROM poll_options o WHERE o.poll_id = :pid ORDER BY o.sort_order`,
      { pid: msg.poll_id, me: me.id })).map((o) => ({
      id: Number(o.id), text: String(o.text), sortOrder: Number(o.sortorder ?? o.sortOrder ?? 0),
      votes: Number(o.votes ?? 0), myVote: Number(o.myvote ?? o.myVote ?? 0),
    }));
    // Quizzes reveal the correct answer only after the user has voted.
    const myVoted = options.some((o) => o.myVote > 0);
    const out: Record<string, unknown> = {
      id: Number(p.id), question: String(p.question),
      allowMultiple: Number(p.allowmultiple ?? p.allowMultiple ?? 0),
      isQuiz: Number(p.isquiz ?? p.isQuiz ?? 0),
      options,
    };
    if (!(Number(out.isQuiz) === 1 && !myVoted)) {
      out.correctOptionId = p.correctoptionid ?? p.correctOptionId ?? null;
    }
    return out;
  }

  async votePoll(me: AuthUser, messageId: number, dto: VoteDto) {
    const msg = await this.getMessageForUserSafe(me, messageId);
    if (!msg.poll_id) throw new NotFoundException('Not a poll message');
    const poll = await this.oracle.query<{ allow_multiple: number; is_quiz: number }>(
      `SELECT allow_multiple, is_quiz FROM polls WHERE id = :pid`, { pid: msg.poll_id });
    const p = poll[0];
    if (!p) throw new NotFoundException('Poll not found');
    if (!p.allow_multiple && dto.optionIds.length !== 1) {
      throw new BadRequestException('This poll allows one answer');
    }
    await this.oracle.transaction(async (conn) => {
      if (!p.allow_multiple) {
        await conn.execute(
          `DELETE FROM poll_votes WHERE poll_id = :pid AND user_id = :me`,
          { pid: msg.poll_id, me: me.id });
      }
      // validate options belong to poll
      const opts = await this.oracle.query<{ id: number }>(
        `SELECT id FROM poll_options WHERE poll_id = :pid`, { pid: msg.poll_id });
      const validIds = new Set(opts.map((o) => Number(o.id)));
      for (const oid of dto.optionIds) {
        if (!validIds.has(oid)) throw new BadRequestException('Invalid poll option');
        await conn.execute(
          `MERGE INTO poll_votes v
           USING (SELECT :pid AS poll_id, :oid AS option_id, :me AS user_id FROM dual) s
           ON (v.poll_id = s.poll_id AND v.option_id = s.option_id AND v.user_id = s.user_id)
           WHEN NOT MATCHED THEN INSERT (poll_id, option_id, user_id, voted_at)
             VALUES (:pid, :oid, :me, SYSTIMESTAMP)`,
          { pid: msg.poll_id, oid, me: me.id });
      }
    });
    this.realtime.emitToConversation(msg.conversation_id as number, 'poll:update',
      { messageId, pollId: msg.poll_id });
    return this.getPoll(me, messageId);
  }

  // ============================================================
  // Threads
  // ============================================================
  async listThread(me: AuthUser, convId: number, rootId: number, beforeId?: number, limit = 50) {
    await this.chat.assertMember(me.id, convId);
    const lim = Math.min(Math.max(limit, 1), 100);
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
    return this.oracle.query(
      `${MSG_SELECT}
       WHERE m.conversation_id = :cid AND m.thread_root_id = :root
         AND m.is_deleted = 0 AND m.deleted_for_everyone = 0
         AND m.id NOT IN (SELECT message_id FROM message_deletions WHERE user_id = :me)
         ${beforeId ? 'AND m.id < :before' : ''}
       ORDER BY m.id DESC FETCH FIRST :lim ROWS ONLY`,
      beforeId
        ? { cid: convId, root: rootId, me: me.id, before: beforeId, lim }
        : { cid: convId, root: rootId, me: me.id, lim });
  }

  // ============================================================
  // Delivery / read receipts
  // ============================================================
  async markDelivered(me: AuthUser, messageIds: number[]) {
    const ids = [...new Set(messageIds)].slice(0, 200);
    for (const mid of ids) {
      const msg = await this.chat.getMessageForUser(me, mid).catch(() => null);
      if (!msg) continue;
      await this.oracle.execute(
        `MERGE INTO message_receipts r
         USING (SELECT :mid AS message_id, :me AS user_id FROM dual) s
         ON (r.message_id = s.message_id AND r.user_id = s.user_id)
         WHEN MATCHED THEN UPDATE SET r.delivered_at = SYSTIMESTAMP
         WHEN NOT MATCHED THEN INSERT (message_id, user_id, delivered_at)
           VALUES (:mid, :me, SYSTIMESTAMP)`,
        { mid, me: me.id });
    }
    if (ids.length) {
      this.realtime.emitToConversation(
        (await this.chat.getMessage(ids[0]))?.conversation_id as number,
        'message:delivered', { userId: me.id, messageIds: ids });
    }
    return { delivered: ids.length };
  }

  /** Per-message delivery/read status for the conversation view. */
  async receiptStatus(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const conv = await this.chat.getConversation(me, convId);
    if (conv.type === 'DIRECT') {
      const other = await this.oracle.query<{ user_id: number; last_read_message_id: number }>(
        `SELECT user_id, last_read_message_id FROM conversation_members
         WHERE conversation_id = :c AND user_id != :me AND left_at IS NULL`,
        { c: convId, me: me.id });
      const otherId = other[0]?.user_id;
      if (!otherId) return { type: 'DIRECT', receipts: [] };
      const presence = await this.lastSeenFor(Number(otherId), me);
      // Read receipts OFF: never expose the other user's read position.
      const rr = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM user_settings
         WHERE user_id = :u AND read_receipts = 0`, { u: otherId });
      const hideRead = Number(rr[0]?.c ?? 0) > 0;
      return {
        type: 'DIRECT', otherUserId: otherId,
        otherOnline: this.realtime.isOnline(Number(otherId)),
        otherLastSeen: presence?.lastSeenAt ?? null,
        otherLastReadId: hideRead ? null : Number(other[0]?.last_read_message_id ?? 0),
        readReceiptsEnabled: !hideRead,
      };
    }
    return { type: conv.type, receipts: [] };
  }

  private async lastSeenFor(userId: number, viewer: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT u.last_seen_at AS lastSeenAt, u.is_online AS isOnline, p.last_seen_visibility AS vis
       FROM users u LEFT JOIN user_privacy p ON p.user_id = u.id
       WHERE u.id = :u`, { u: userId });
    const r = rows[0];
    if (!r) return null;
    const vis = String(r.vis ?? 'EVERYONE').toUpperCase();
    if (vis === 'NOBODY') return null;
    if (vis === 'FRIENDS') {
      const fr = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM friendships
         WHERE status = 'ACCEPTED' AND deleted_at IS NULL
           AND ((user_id = :a AND friend_id = :b) OR (user_id = :b AND friend_id = :a))`,
        { a: viewer.id, b: userId });
      if (Number(fr[0]?.c ?? 0) === 0) return null;
    }
    return { online: this.realtime.isOnline(userId), lastSeenAt: r.lastseenat ?? null };
  }

  // ============================================================
  // Clear / export / global search
  // ============================================================
  async clearChat(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    // Hide every existing message for this user via message_deletions.
    await this.oracle.execute(
      `INSERT INTO message_deletions (id, message_id, user_id, created_at)
       SELECT message_deletions_seq.NEXTVAL, m.id, :me, SYSTIMESTAMP
       FROM messages m
       WHERE m.conversation_id = :cid
         AND NOT EXISTS (SELECT 1 FROM message_deletions d
                         WHERE d.message_id = m.id AND d.user_id = :me)`,
      { me: me.id, cid: convId });
    return { cleared: true };
  }

  async exportChat(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const conv = await this.chat.getConversation(me, convId);
    const messages = await this.oracle.query(
      `SELECT m.id, m.sender_id, u.display_name AS sender, m.msg_type AS msgType,
              m.content, m.created_at AS createdAt, m.is_edited AS isEdited,
              m.reply_to_id AS replyToId
       FROM messages m LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = :cid AND m.is_deleted = 0
       ORDER BY m.id`, { cid: convId });
    return {
      conversation: { id: conv.id, type: conv.type, title: conv.title },
      exportedAt: new Date().toISOString(),
      messages,
    };
  }

  async searchAllChats(me: AuthUser, q: string, opts: {
    msgType?: string; fromUserId?: number; dateFrom?: string; dateTo?: string;
    hasMedia?: boolean; limit?: number;
  } = {}) {
    const term = `%${q}%`;
    const lim = Math.min(opts.limit ?? 50, 100);
    const conds = [
      `m.conversation_id IN (SELECT conversation_id FROM conversation_members
        WHERE user_id = :me AND left_at IS NULL AND deleted_at IS NULL)`,
      `m.is_deleted = 0 AND m.deleted_for_everyone = 0`,
      `m.id NOT IN (SELECT message_id FROM message_deletions WHERE user_id = :me)`,
      `(UPPER(m.content) LIKE UPPER(:q) OR UPPER(u.username) LIKE UPPER(:q)
        OR UPPER(u.display_name) LIKE UPPER(:q))`,
    ];
    const binds: Record<string, unknown> = { me: me.id, q: term, lim };
    if (opts.msgType) { conds.push('m.msg_type = :mtype'); binds.mtype = opts.msgType; }
    if (opts.fromUserId) { conds.push('m.sender_id = :sender'); binds.sender = opts.fromUserId; }
    if (opts.dateFrom) { conds.push('m.created_at >= TO_DATE(:df, :dfmt)'); binds.df = opts.dateFrom; binds.dfmt = 'YYYY-MM-DD'; }
    if (opts.dateTo) { conds.push('m.created_at < TO_DATE(:dt, :dfmt) + 1'); binds.dt = opts.dateTo; binds.dfmt2 = 'YYYY-MM-DD'; }
    if (opts.hasMedia) conds.push('m.media_id IS NOT NULL');
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT m.id, m.conversation_id AS convId, m.sender_id AS senderId,
              u.display_name AS senderName, u.avatar_url AS senderAvatar,
              c.title AS convTitle, c.type AS convType,
              m.msg_type AS msgType, SUBSTR(m.content,1,200) AS contentPreview,
              m.media_id AS mediaId, m.created_at AS createdAt
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE ${conds.join(' AND ')}
       ORDER BY m.id DESC FETCH FIRST :lim ROWS ONLY`,
      binds);
    // Normalize to camelCase for API consumers.
    return rows.map((r) => ({
      id: r.id, convId: Number(r.convid), senderId: r.senderid,
      senderName: r.sendername, senderAvatar: r.senderavatar,
      convTitle: r.convtitle, convType: r.convtype,
      msgType: r.msgtype, contentPreview: r.contentpreview,
      mediaId: r.mediaid, createdAt: r.createdat,
    }));
  }

  /** Shared media / files / links inside one conversation. */
  async conversationMedia(me: AuthUser, convId: number, kind: 'media' | 'files' | 'links') {
    await this.chat.assertMember(me.id, convId);
    if (kind === 'links') {
      const rows = await this.oracle.query<Record<string, unknown>>(
        `SELECT m.id, m.content AS url, m.created_at AS createdAt, u.display_name AS senderName
         FROM messages m LEFT JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = :cid AND m.is_deleted = 0
           AND (m.content LIKE 'http://%' OR m.content LIKE 'https://%')
         ORDER BY m.id DESC FETCH FIRST 100 ROWS ONLY`, { cid: convId });
      return rows.map((r) => ({ id: r.id, url: r.url, createdAt: r.createdat, senderName: r.sendername }));
    }
    const typeCond = kind === 'media'
      ? `m.media_id IS NOT NULL AND m.msg_type IN ('IMAGE','VIDEO','VOICE','AUDIO','STICKER')`
      : `m.media_id IS NOT NULL AND m.msg_type IN ('FILE','DOCUMENT')`;
    const files = await this.oracle.query<Record<string, unknown>>(
      `SELECT m.id, m.msg_type AS msgType, m.content, m.media_id AS mediaId,
              m.created_at AS createdAt, u.display_name AS senderName
       FROM messages m LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = :cid AND ${typeCond}
         AND m.is_deleted = 0 AND m.deleted_for_everyone = 0
       ORDER BY m.id DESC FETCH FIRST 100 ROWS ONLY`, { cid: convId });
    return files.map((r) => ({
      id: r.id, msgType: r.msgtype, content: r.content, mediaId: r.mediaid,
      createdAt: r.createdat, senderName: r.sendername,
    }));
  }

  // ============================================================
  // Group administration: invites, join approval, roles, announcements
  // ============================================================
  async createInvite(me: AuthUser, convId: number, opts: { maxUses?: number; expiresInHours?: number } = {}) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.type === 'DIRECT') throw new BadRequestException('Direct chats have no invite links');
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can create invite links');
    }
    const token = crypto.randomBytes(24).toString('base64url');
    const expires = opts.expiresInHours
      ? new Date(Date.now() + opts.expiresInHours * 3600_000) : null;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO group_invites (id, conversation_id, token, created_by, max_uses, expires_at, created_at)
         VALUES (group_invites_seq.NEXTVAL, :cid, :tok, :me, :max_uses, :exp_at, SYSTIMESTAMP)
         RETURNING id INTO :iid`,
        { cid: convId, tok: token, me: me.id, max_uses: opts.maxUses ?? null, exp_at: expires,
          iid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
      return r.outBinds.iid as number;
    });
    return { id, token, expiresAt: expires?.toISOString() ?? null };
  }

  async listInvites(me: AuthUser, convId: number) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can view invite links');
    }
    const invs = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, token, max_uses AS maxUses, use_count AS useCount,
              expires_at AS expiresAt, revoked_at AS revokedAt, created_at AS createdAt
       FROM group_invites WHERE conversation_id = :cid ORDER BY id DESC`, { cid: convId });
    return invs.map((i) => ({
      id: i.id, token: i.token, max_uses: i.maxuses, useCount: i.usecount,
      expiresAt: i.expiresat, revokedAt: i.revokedat, createdAt: i.createdat,
    }));
  }

  async revokeInvite(me: AuthUser, convId: number, inviteId: number) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can revoke invite links');
    }
    await this.oracle.execute(
      `UPDATE group_invites SET revoked_at = SYSTIMESTAMP WHERE id = :id AND conversation_id = :cid`,
      { id: inviteId, cid: convId });
    return { revoked: true };
  }

  /** Join a group via invite token. Creates a join request when approval is required. */
  async joinByInvite(me: AuthUser, token: string) {
    const inv = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, conversation_id AS convId, max_uses AS maxUses, use_count AS useCount,
              expires_at AS expiresAt, revoked_at AS revokedAt
       FROM group_invites WHERE token = :tok`, { tok: token });
    const i = inv[0];
    if (!i) throw new NotFoundException('Invite link not found');
    if (i.revokedat) throw new ForbiddenException('Invite link revoked');
    if (i.expiresat && new Date(i.expiresat as string) < new Date()) {
      throw new ForbiddenException('Invite link expired');
    }
    if (i.maxuses != null && Number(i.usecount) >= Number(i.maxuses)) {
      throw new ForbiddenException('Invite link exhausted');
    }
    const convId = Number(i.convid);
    const conv = await this.oracle.query<{ type: string; require_approval: number }>(
      `SELECT type, NVL(require_approval,0) AS require_approval FROM conversations WHERE id = :cid`,
      { cid: convId });
    if (!conv[0] || conv[0].type === 'DIRECT') throw new NotFoundException('Invalid invite');

    // Already a member?
    const mem = await this.oracle.query<{ id: number }>(
      `SELECT id FROM conversation_members
       WHERE conversation_id = :cid AND user_id = :me AND left_at IS NULL AND deleted_at IS NULL`,
      { cid: convId, me: me.id });
    if (mem[0]) return { joined: true, conversationId: convId, alreadyMember: true };

    if (Number(conv[0].require_approval) === 1) {
      await this.oracle.execute(
        `MERGE INTO group_join_requests r
         USING (SELECT :cid AS conversation_id, :me AS user_id FROM dual) s
         ON (r.conversation_id = s.conversation_id AND r.user_id = s.user_id)
         WHEN MATCHED THEN UPDATE SET r.status = 'PENDING', r.decided_at = NULL
         WHEN NOT MATCHED THEN INSERT (id, conversation_id, user_id, status, created_at)
           VALUES (group_join_requests_seq.NEXTVAL, :cid, :me, 'PENDING', SYSTIMESTAMP)`,
        { cid: convId, me: me.id });
      return { joined: false, pending: true, conversationId: convId };
    }

    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `MERGE INTO conversation_members cm
         USING (SELECT :cid AS conversation_id, :me AS user_id FROM dual) s
         ON (cm.conversation_id = s.conversation_id AND cm.user_id = s.user_id)
         WHEN MATCHED THEN UPDATE SET cm.left_at = NULL, cm.deleted_at = NULL,
           cm.joined_at = SYSTIMESTAMP
         WHEN NOT MATCHED THEN INSERT (id, conversation_id, user_id, role, joined_at)
           VALUES (conversation_members_seq.NEXTVAL, :cid, :me, 'MEMBER', SYSTIMESTAMP)`,
        { cid: convId, me: me.id });
      await conn.execute(
        `UPDATE group_invites SET use_count = use_count + 1 WHERE id = :iid`,
        { iid: i.id });
    });
    return { joined: true, conversationId: convId };
  }

  async listJoinRequests(me: AuthUser, convId: number) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can view join requests');
    }
    const reqs = await this.oracle.query<Record<string, unknown>>(
      `SELECT r.id, r.user_id AS userId, u.username, u.display_name, u.avatar_url,
              r.created_at AS createdAt
       FROM group_join_requests r JOIN users u ON u.id = r.user_id
       WHERE r.conversation_id = :cid AND r.status = 'PENDING'
       ORDER BY r.id`, { cid: convId });
    return reqs.map((r) => ({ id: r.id, userId: r.userid, username: r.username,
      display_name: r.display_name, avatar_url: r.avatar_url, createdAt: r.createdat }));
  }

  async decideJoinRequest(me: AuthUser, convId: number, requestId: number, approve: boolean) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can decide join requests');
    }
    const req = await this.oracle.query<{ user_id: number; status: string }>(
      `SELECT user_id, status FROM group_join_requests WHERE id = :id AND conversation_id = :cid`,
      { id: requestId, cid: convId });
    const r = req[0];
    if (!r) throw new NotFoundException('Join request not found');
    if (r.status !== 'PENDING') throw new BadRequestException('Request already decided');
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE group_join_requests SET status = :st, decided_by = :me, decided_at = SYSTIMESTAMP
         WHERE id = :id`,
        { st: approve ? 'APPROVED' : 'DECLINED', me: me.id, id: requestId });
      if (approve) {
        await conn.execute(
          `MERGE INTO conversation_members cm
           USING (SELECT :cid AS conversation_id, :usr AS user_id FROM dual) s
           ON (cm.conversation_id = s.conversation_id AND cm.user_id = s.user_id)
           WHEN MATCHED THEN UPDATE SET cm.left_at = NULL, cm.deleted_at = NULL,
             cm.joined_at = SYSTIMESTAMP
           WHEN NOT MATCHED THEN INSERT (id, conversation_id, user_id, role, joined_at)
             VALUES (conversation_members_seq.NEXTVAL, :cid, :usr, 'MEMBER', SYSTIMESTAMP)`,
          { cid: convId, usr: r.user_id });
      }
    });
    return { status: approve ? 'APPROVED' : 'DECLINED' };
  }

  async setMemberRole(me: AuthUser, convId: number, userId: number, role: 'ADMIN' | 'MEMBER') {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.type === 'DIRECT') throw new BadRequestException('Roles apply to groups only');
    if (conv.my_role !== 'OWNER') throw new ForbiddenException('Only the owner can change roles');
    if (userId === me.id) throw new BadRequestException('Cannot change your own role');
    const n = await this.oracle.execute(
      `UPDATE conversation_members SET role = :newrole
       WHERE conversation_id = :cid AND user_id = :usr AND left_at IS NULL`,
      { newrole: role, cid: convId, usr: userId });
    if (!n) throw new NotFoundException('Member not found');
    this.realtime.emitToConversation(convId, 'member:role', { userId, role });
    return { userId, role };
  }

  async searchMembers(me: AuthUser, convId: number, q: string) {
    await this.chat.assertMember(me.id, convId);
    const found = await this.oracle.query<Record<string, unknown>>(
      `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_online,
              cm.role, cm.joined_at AS joinedAt
       FROM conversation_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id = :cid AND cm.left_at IS NULL AND cm.deleted_at IS NULL
         AND u.deleted_at IS NULL
         AND (UPPER(u.username) LIKE UPPER(:q) OR UPPER(u.display_name) LIKE UPPER(:q))
       ORDER BY u.display_name FETCH FIRST 50 ROWS ONLY`,
      { cid: convId, q: `%${q}%` });
    return found.map((m) => ({ ...m, user_id: m.user_id, joinedAt: m.joinedat }));
  }

  /** Group announcement: a SYSTEM message flagged is_announcement. */
  async announce(me: AuthUser, convId: number, content: string) {
    const conv = await this.chat.getConversation(me, convId);
    if (conv.type === 'DIRECT') throw new BadRequestException('Announcements are for groups');
    if (conv.my_role !== 'OWNER' && conv.my_role !== 'ADMIN') {
      throw new ForbiddenException('Only admins can post announcements');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO messages (id, conversation_id, sender_id, msg_type, content,
           is_announcement, created_at)
         VALUES (messages_seq.NEXTVAL, :cid, :me, 'SYSTEM', :content, 1, SYSTIMESTAMP)
         RETURNING id INTO :mid`,
        { cid: convId, me: me.id, content,
          mid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
      const mid = r.outBinds.mid as number;
      await conn.execute(
        `UPDATE conversations SET last_message_id = :mid, updated_at = SYSTIMESTAMP WHERE id = :cid`,
        { mid, cid: convId });
      return mid;
    });
    const msg = await this.chat.getMessage(id);
    this.realtime.emitToConversation(convId, 'message:new', msg);
    return msg;
  }

  // ============================================================
  // Calls — signaling state machine persisted in Oracle; media is WebRTC.
  // ============================================================
  async startCall(me: AuthUser, convId: number, callType: 'VOICE' | 'VIDEO') {
    await this.chat.assertMember(me.id, convId);
    const conv = await this.chat.getConversation(me, convId);
    const isGroup = conv.type !== 'DIRECT';
    const callee = isGroup ? null : await this.otherMember(convId, me.id);
    if (!isGroup && !callee) throw new BadRequestException('No callee found');
    if (!isGroup && this.realtime.isOnline(callee!.user_id as number) === false) {
      // Still record the call — it will show as missed when unanswered.
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO calls (id, conversation_id, caller_id, call_type, status, is_group, created_at)
         VALUES (calls_seq.NEXTVAL, :cid, :me, :ct, 'RINGING', :grp, SYSTIMESTAMP)
         RETURNING id INTO :callId`,
        { cid: convId, me: me.id, ct: callType, grp: isGroup ? 1 : 0,
          callId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
      const callId = r.outBinds.callId as number;
      await conn.execute(
        `INSERT INTO call_participants (call_id, user_id, invited_at, joined_at)
         VALUES (:callId, :me, SYSTIMESTAMP, SYSTIMESTAMP)`,
        { callId, me: me.id });
      const members = await this.oracle.query<{ user_id: number }>(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = :cid AND user_id != :me AND left_at IS NULL`,
        { cid: convId, me: me.id });
      for (const m of members) {
        await conn.execute(
          `INSERT INTO call_participants (call_id, user_id, invited_at)
           VALUES (:callId, :u, SYSTIMESTAMP)`,
          { callId, u: m.user_id });
      }
      return callId;
    });
    const payload = {
      callId: id, conversationId: convId, callerId: me.id,
      callType, isGroup, createdAt: new Date().toISOString(),
    };
    this.realtime.emitToConversation(convId, 'call:incoming', payload);
    return payload;
  }

  async answerCall(me: AuthUser, callId: number) {
    const call = await this.getCall(callId);
    if (call.status !== 'RINGING') throw new BadRequestException('Call is not ringing');
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE calls SET status = 'ACTIVE', answered_at = SYSTIMESTAMP WHERE id = :id`,
        { id: callId });
      await conn.execute(
        `UPDATE call_participants SET joined_at = SYSTIMESTAMP WHERE call_id = :id AND user_id = :me`,
        { id: callId, me: me.id });
    });
    this.realtime.emitToConversation(call.conversation_id, 'call:answered',
      { callId, userId: me.id });
    return { callId, status: 'ACTIVE' };
  }

  async rejectCall(me: AuthUser, callId: number) {
    const call = await this.getCall(callId);
    if (call.status !== 'RINGING') throw new BadRequestException('Call is not ringing');
    await this.endCallInternal(callId, 'DECLINED');
    this.realtime.emitToConversation(call.conversation_id, 'call:rejected',
      { callId, userId: me.id });
    return { callId, status: 'DECLINED' };
  }

  async endCall(me: AuthUser, callId: number) {
    const call = await this.getCall(callId);
    await this.oracle.execute(
      `UPDATE call_participants SET left_at = SYSTIMESTAMP WHERE call_id = :id AND user_id = :me`,
      { id: callId, me: me.id });
    const still = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM call_participants WHERE call_id = :id AND left_at IS NULL`,
      { id: callId });
    const status = call.status === 'RINGING' && Number(still[0]?.c ?? 0) <= 1
      ? 'CANCELLED' : (Number(still[0]?.c ?? 0) <= 1 ? 'COMPLETED' : 'ACTIVE');
    await this.endCallInternal(callId, status);
    this.realtime.emitToConversation(call.conversation_id, 'call:ended',
      { callId, userId: me.id, status });
    return { callId, status };
  }

  /** WebRTC signaling relay — SDP offer/answer and ICE candidates. */
  async signalCall(me: AuthUser, callId: number, targetUserId: number, data: unknown) {
    const call = await this.getCall(callId);
    await this.chat.assertMember(me.id, call.conversation_id as number);
    const part = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM call_participants WHERE call_id = :id AND user_id = :u`,
      { id: callId, u: targetUserId });
    if (!part[0] || Number(part[0].c) === 0) throw new ForbiddenException('Not a call participant');
    this.realtime.emitToUser(targetUserId, 'call:signal',
      { callId, fromUserId: me.id, data });
    return { relayed: true };
  }

  async callHistory(me: AuthUser, limit = 50) {
    // Calls in conversations I'm a member of.
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT c.id, c.conversation_id AS convId, c.caller_id AS callerId,
              u.display_name AS callerName, c.call_type AS callType, c.status,
              c.is_group AS isGroup, c.created_at AS createdAt, c.answered_at AS answeredAt,
              c.ended_at AS endedAt
       FROM calls c JOIN users u ON u.id = c.caller_id
       WHERE c.conversation_id IN (SELECT conversation_id FROM conversation_members
         WHERE user_id = :me AND left_at IS NULL AND deleted_at IS NULL)
         AND (c.caller_id = :me OR EXISTS (SELECT 1 FROM call_participants p
           WHERE p.call_id = c.id AND p.user_id = :me))
       ORDER BY c.id DESC FETCH FIRST :lim ROWS ONLY`,
      { me: me.id, lim: Math.min(limit, 100) });
    return rows.map((c) => ({
      id: c.id, convId: Number(c.convid), callerId: c.callerid,
      callerName: c.callername, callType: c.calltype, status: c.status,
      isGroup: c.isgroup, createdAt: c.createdat,
      answeredAt: c.answeredat, endedAt: c.endedat,
    }));
  }

  private async getCall(callId: number): Promise<{
    id: number; conversation_id: number; caller_id: number;
    call_type: string; status: string; is_group: number;
  }> {
    const rows = await this.oracle.query<{
      id: number; conversation_id: number; caller_id: number;
      call_type: string; status: string; is_group: number;
    }>(
      `SELECT id, conversation_id, caller_id, call_type, status, is_group
       FROM calls WHERE id = :id`, { id: callId });
    const c = rows[0];
    if (!c) throw new NotFoundException('Call not found');
    return c;
  }

  private async endCallInternal(callId: number, status: string) {
    await this.oracle.execute(
      `UPDATE calls SET status = :st, ended_at = SYSTIMESTAMP WHERE id = :id AND status != 'COMPLETED'`,
      { st: status, id: callId });
  }

  private async otherMember(convId: number, excludeUserId: number) {
    const rows = await this.oracle.query<{ user_id: number }>(
      `SELECT user_id FROM conversation_members
       WHERE conversation_id = :cid AND user_id != :me AND left_at IS NULL
       FETCH FIRST 1 ROWS ONLY`, { cid: convId, me: excludeUserId });
    return rows[0] ?? null;
  }

  // ============================================================
  // Business chat: settings, agents, labels, assignment
  // ============================================================
  private async assertBusinessAccess(userId: number, businessId: number) {
    const rows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM businesses b
       WHERE b.id = :bid AND b.deleted_at IS NULL
         AND (b.owner_id = :me OR EXISTS (SELECT 1 FROM business_staff s
           WHERE s.business_id = b.id AND s.user_id = :me AND s.status = 'ACTIVE'))`,
      { bid: businessId, me: userId });
    if (!rows[0] || Number(rows[0].c) === 0) {
      throw new ForbiddenException('Not authorized for this business');
    }
  }

  async getBusinessChatSettings(userId: number, businessId: number) {
    await this.assertBusinessAccess(userId, businessId);
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT auto_reply_enabled AS autoReplyEnabled, welcome_message AS welcomeMessage,
              away_message AS awayMessage, away_from AS awayFrom, away_to AS awayTo,
              quick_replies AS quickReplies
       FROM business_chat_settings WHERE business_id = :bid`, { bid: businessId });
    const r = rows[0];
    return r ? {
      autoReplyEnabled: Number(r.autoreplyenabled), welcomeMessage: r.welcomemessage,
      awayMessage: r.awaymessage, awayFrom: r.awayfrom, awayTo: r.awayto,
      quickReplies: r.quickreplies,
    } : { autoReplyEnabled: 0, welcomeMessage: null, awayMessage: null,
      awayFrom: null, awayTo: null, quickReplies: null };
  }

  async updateBusinessChatSettings(userId: number, businessId: number, dto: BusinessChatSettingsDto) {
    await this.assertBusinessAccess(userId, businessId);
    const quick = dto.quickReplies ? JSON.stringify(JSON.parse(dto.quickReplies)) : undefined;
    await this.oracle.execute(
      `MERGE INTO business_chat_settings s
       USING (SELECT :bid AS business_id FROM dual) b
       ON (s.business_id = b.business_id)
       WHEN MATCHED THEN UPDATE SET
         s.auto_reply_enabled = NVL(:auto, s.auto_reply_enabled),
         s.welcome_message = NVL(:welcome, s.welcome_message),
         s.away_message = NVL(:away, s.away_message),
         s.away_from = NVL(:afrom, s.away_from),
         s.away_to = NVL(:ato, s.away_to),
         s.quick_replies = NVL(:qr, s.quick_replies),
         s.updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (business_id, auto_reply_enabled, welcome_message,
         away_message, away_from, away_to, quick_replies, updated_at)
         VALUES (:bid, NVL(:auto,0), :welcome, :away, :afrom, :ato, :qr, SYSTIMESTAMP)`,
      {
        bid: businessId,
        auto: dto.autoReplyEnabled === undefined ? null : (dto.autoReplyEnabled ? 1 : 0),
        welcome: dto.welcomeMessage ?? null,
        away: dto.awayMessage ?? null,
        afrom: dto.awayFrom ?? null, ato: dto.awayTo ?? null,
        qr: quick ?? null,
      });
    return this.getBusinessChatSettings(userId, businessId);
  }

  async listBusinessAgents(userId: number, businessId: number) {
    await this.assertBusinessAccess(userId, businessId);
    const agents = await this.oracle.query<Record<string, unknown>>(
      `SELECT a.user_id AS userId, u.username, u.display_name, u.avatar_url,
              a.is_primary AS isPrimary, a.created_at AS createdAt
       FROM business_chat_agents a JOIN users u ON u.id = a.user_id
       WHERE a.business_id = :bid ORDER BY a.is_primary DESC, a.created_at`,
      { bid: businessId });
    return agents.map((a) => ({ agentUserId: a.userid, username: a.username,
      display_name: a.display_name, avatar_url: a.avatar_url,
      isPrimary: a.isprimary, createdAt: a.createdat }));
  }

  async addBusinessAgent(userId: number, businessId: number, agentUserId: number, isPrimary = false) {
    await this.assertBusinessAccess(userId, businessId);
    // Agent must be staff or owner of the business.
    const ok = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM businesses b
       WHERE b.id = :bid AND (b.owner_id = :aid OR EXISTS
         (SELECT 1 FROM business_staff s WHERE s.business_id = b.id AND s.user_id = :aid
          AND s.status = 'ACTIVE'))`,
      { bid: businessId, aid: agentUserId });
    if (!ok[0] || Number(ok[0].c) === 0) {
      throw new BadRequestException('User is not staff of this business');
    }
    await this.oracle.execute(
      `MERGE INTO business_chat_agents a
       USING (SELECT :bid AS business_id, :aid AS user_id FROM dual) s
       ON (a.business_id = s.business_id AND a.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET a.is_primary = :prim
       WHEN NOT MATCHED THEN INSERT (business_id, user_id, is_primary, created_at)
         VALUES (:bid, :aid, :prim, SYSTIMESTAMP)`,
      { bid: businessId, aid: agentUserId, prim: isPrimary ? 1 : 0 });
    return { added: true };
  }

  async removeBusinessAgent(userId: number, businessId: number, agentUserId: number) {
    await this.assertBusinessAccess(userId, businessId);
    await this.oracle.execute(
      `DELETE FROM business_chat_agents WHERE business_id = :bid AND user_id = :aid`,
      { bid: businessId, aid: agentUserId });
    return { removed: true };
  }

  /** Label a customer conversation. */
  async setConversationLabel(me: AuthUser, convId: number, label: string | null) {
    await this.chat.assertMember(me.id, convId);
    await this.oracle.execute(
      `DELETE FROM chat_customer_labels WHERE conversation_id = :cid`, { cid: convId });
    if (label) {
      await this.oracle.execute(
        `INSERT INTO chat_customer_labels (conversation_id, label, created_at)
         VALUES (:cid, :lbl, SYSTIMESTAMP)`, { cid: convId, lbl: label.slice(0, 50) });
    }
    return { label };
  }

  async getConversationLabel(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const rows = await this.oracle.query<{ label: string }>(
      `SELECT label FROM chat_customer_labels WHERE conversation_id = :cid`, { cid: convId });
    return { label: rows[0]?.label ?? null };
  }

  /** Assign a conversation to a support agent. */
  async assignConversation(me: AuthUser, convId: number, agentUserId: number | null) {
    await this.chat.assertMember(me.id, convId);
    await this.oracle.execute(
      `DELETE FROM chat_assignments WHERE conversation_id = :cid`, { cid: convId });
    if (agentUserId) {
      await this.oracle.execute(
        `INSERT INTO chat_assignments (conversation_id, agent_user_id, assigned_by, assigned_at)
         VALUES (:cid, :aid, :me, SYSTIMESTAMP)`,
        { cid: convId, aid: agentUserId, me: me.id });
      await this.notifications.create(agentUserId, 'CHAT_ASSIGNMENT',
        'Conversation assigned to you', `Conversation #${convId}`, `/chat?c=${convId}`);
    }
    return { assigned: agentUserId };
  }

  async getAssignment(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT a.agent_user_id AS agentUserId, u.username, u.display_name, u.avatar_url,
              a.assigned_at AS assignedAt
       FROM chat_assignments a JOIN users u ON u.id = a.agent_user_id
       WHERE a.conversation_id = :cid`, { cid: convId });
    const r = rows[0];
    return r ? { agentUserId: r.agentuserid, username: r.username,
      display_name: r.display_name, avatar_url: r.avatar_url, assignedAt: r.assignedat } : null;
  }

  // ============================================================
  // Encryption device registry — server stores public keys + wrapped
  // conversation keys only; it never sees plaintext or private keys.
  // ============================================================
  async registerDevice(me: AuthUser, body: {
    deviceId: string; label?: string; publicKey: string; algorithm?: string;
  }) {
    if (!body.deviceId || !body.publicKey) {
      throw new BadRequestException('deviceId and publicKey required');
    }
    const fingerprint = crypto.createHash('sha256').update(body.publicKey).digest('hex');
    await this.oracle.execute(
      `MERGE INTO encryption_devices d
       USING (SELECT :me AS user_id, :did AS device_id FROM dual) s
       ON (d.user_id = s.user_id AND d.device_id = s.device_id)
       WHEN MATCHED THEN UPDATE SET d.public_key = :pk, d.label = :lbl,
         d.fingerprint = :fp, d.last_seen_at = SYSTIMESTAMP, d.revoked_at = NULL
       WHEN NOT MATCHED THEN INSERT (id, user_id, device_id, label, public_key,
         fingerprint, last_seen_at, created_at)
         VALUES (encryption_devices_seq.NEXTVAL, :me, :did, :lbl, :pk, :fp,
           SYSTIMESTAMP, SYSTIMESTAMP)`,
      { me: me.id, did: body.deviceId.slice(0, 128), lbl: body.label ?? null,
        pk: body.publicKey, fp: fingerprint });
    return { registered: true, fingerprint };
  }

  async listDevices(me: AuthUser, targetUserId?: number) {
    const uid = targetUserId ?? me.id;
    if (uid !== me.id) {
      // Public keys of other users are needed for key exchange; only exposed
      // for users who share a conversation (or are the same user).
      const shared = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM conversation_members a
         JOIN conversation_members b ON b.conversation_id = a.conversation_id
         WHERE a.user_id = :me AND b.user_id = :them
           AND a.left_at IS NULL AND b.left_at IS NULL`,
        { me: me.id, them: uid });
      if (Number(shared[0]?.c ?? 0) === 0) {
        throw new ForbiddenException('No shared conversation with this user');
      }
    }
    const devs = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, device_id AS deviceId, label, public_key AS publicKey,
              fingerprint, verified_at AS verifiedAt, revoked_at AS revokedAt,
              last_seen_at AS lastSeenAt, created_at AS createdAt
       FROM encryption_devices WHERE user_id = :u AND revoked_at IS NULL
       ORDER BY created_at`, { u: uid });
    return devs.map((d) => ({
      id: d.id, deviceId: d.deviceid, label: d.label, publicKey: d.publickey,
      fingerprint: d.fingerprint, verifiedAt: d.verifiedat, revokedAt: d.revokedat,
      lastSeenAt: d.lastseenat, createdAt: d.createdat,
    }));
  }

  async revokeDevice(me: AuthUser, deviceRowId: number) {
    const n = await this.oracle.execute(
      `UPDATE encryption_devices SET revoked_at = SYSTIMESTAMP
       WHERE id = :id AND user_id = :me AND revoked_at IS NULL`,
      { id: deviceRowId, me: me.id });
    if (!n) throw new NotFoundException('Device not found');
    // Security notification for key-compromise visibility.
    await this.notifications.create(me.id, 'SECURITY_DEVICE_REVOKED',
      'Encryption device revoked', 'An encryption device was revoked.', '/account');
    return { revoked: true };
  }

  /** Mark another user's device fingerprint as verified (safety-number style). */
  async verifyDevice(me: AuthUser, targetUserId: number, deviceId: string) {
    const shared = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM conversation_members a
       JOIN conversation_members b ON b.conversation_id = a.conversation_id
       WHERE a.user_id = :me AND b.user_id = :them
         AND a.left_at IS NULL AND b.left_at IS NULL`,
      { me: me.id, them: targetUserId });
    if (Number(shared[0]?.c ?? 0) === 0) {
      throw new ForbiddenException('No shared conversation with this user');
    }
    const n = await this.oracle.execute(
      `UPDATE encryption_devices SET verified_at = SYSTIMESTAMP, verified_by = :me
       WHERE user_id = :u AND device_id = :did AND revoked_at IS NULL`,
      { me: me.id, u: targetUserId, did: deviceId });
    if (!n) throw new NotFoundException('Device not found');
    return { verified: true };
  }

  /** Upload a wrapped conversation-key package for a member's device. */
  async uploadKeyPackage(me: AuthUser, body: {
    conversationId: number; recipientUserId: number; algorithm: string; ciphertext: string;
  }) {
    await this.chat.assertMember(me.id, body.conversationId);
    const recip = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM conversation_members
       WHERE conversation_id = :cid AND user_id = :u AND left_at IS NULL`,
      { cid: body.conversationId, u: body.recipientUserId });
    if (!recip[0] || Number(recip[0].c) === 0) {
      throw new BadRequestException('Recipient is not a conversation member');
    }
    if (!body.algorithm || !body.ciphertext) {
      throw new BadRequestException('algorithm and ciphertext required');
    }
    await this.oracle.execute(
      `INSERT INTO conversation_key_packages (id, conversation_id, sender_user_id,
         recipient_user_id, algorithm, ciphertext, created_at)
       VALUES (conversation_key_packages_seq.NEXTVAL, :cid, :me, :rcp, :alg, :ct, SYSTIMESTAMP)`,
      { cid: body.conversationId, me: me.id, rcp: body.recipientUserId,
        alg: body.algorithm.slice(0, 30), ct: body.ciphertext });
    return { uploaded: true };
  }

  async fetchKeyPackages(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const pkgs = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, sender_user_id AS senderUserId, recipient_user_id AS recipientUserId,
              algorithm, ciphertext, created_at AS createdAt
       FROM conversation_key_packages
       WHERE conversation_id = :cid AND recipient_user_id = :me
       ORDER BY id DESC FETCH FIRST 100 ROWS ONLY`,
      { cid: convId, me: me.id });
    return pkgs.map((k) => ({ id: k.id, senderUserId: k.senderuserid,
      recipientUserId: k.recipientuserid, algorithm: k.algorithm,
      ciphertext: k.ciphertext, createdAt: k.createdat }));
  }

  // ============================================================
  // Message requests (DM inbox requests)
  // ============================================================
  async acceptMessageRequest(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const conv = await this.oracle.query<{ type: string }>(
      `SELECT type FROM conversations WHERE id = :c`, { c: convId });
    if (conv[0]?.type !== 'DIRECT') throw new BadRequestException('Only direct chats have message requests');
    const n = await this.oracle.execute(
      `UPDATE conversation_members SET request_state = 'ACCEPTED', request_spam = 0
       WHERE conversation_id = :c AND user_id = :me AND request_state = 'PENDING'`,
      { c: convId, me: me.id });
    if (!n) throw new NotFoundException('No pending message request');
    this.realtime.emitToConversation(convId, 'chat:request',
      { conversationId: convId, userId: me.id, state: 'ACCEPTED' });
    return { accepted: true };
  }

  async declineMessageRequest(me: AuthUser, convId: number, spam = false) {
    await this.chat.assertMember(me.id, convId);
    const conv = await this.oracle.query<{ type: string }>(
      `SELECT type FROM conversations WHERE id = :c`, { c: convId });
    if (conv[0]?.type !== 'DIRECT') throw new BadRequestException('Only direct chats have message requests');
    await this.oracle.execute(
      `UPDATE conversation_members SET request_state = 'DECLINED', request_spam = :spam
       WHERE conversation_id = :c AND user_id = :me`,
      { c: convId, me: me.id, spam: spam ? 1 : 0 });
    this.realtime.emitToConversation(convId, 'chat:request',
      { conversationId: convId, userId: me.id, state: 'DECLINED' });
    return { declined: true };
  }

  /** Move the latest incoming message back to unread for this member. */
  async markConversationUnread(me: AuthUser, convId: number) {
    await this.chat.assertMember(me.id, convId);
    const incoming = await this.oracle.query<{ id: number }>(
      `SELECT id FROM messages
       WHERE conversation_id = :c AND sender_id != :me
         AND is_deleted = 0 AND deleted_for_everyone = 0
       ORDER BY id DESC FETCH FIRST 2 ROWS ONLY`,
      { c: convId, me: me.id });
    // Point last_read at the second-most-recent incoming message so the latest
    // one counts as unread; 0 marks everything unread when there is only one.
    const target = incoming.length > 1 ? Number(incoming[1].id) : 0;
    await this.oracle.execute(
      `UPDATE conversation_members SET last_read_message_id = :t
       WHERE conversation_id = :c AND user_id = :me`,
      { t: target, c: convId, me: me.id });
    return { unread: true };
  }

  // ============================================================
  // Messenger notes (24h expiry, friends-only visibility)
  // ============================================================
  async listNotes(me: AuthUser) {
    return this.oracle.query(
      `SELECT n.user_id AS userId, n.content, n.updated_at AS updatedAt,
              u.username, u.display_name AS displayName, u.avatar_url AS avatarUrl,
              u.is_online AS isOnline, u.is_verified AS isVerified
       FROM user_notes n
       JOIN users u ON u.id = n.user_id
       WHERE n.updated_at > SYSTIMESTAMP - 1
         AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
         AND (n.user_id = :me OR EXISTS (
           SELECT 1 FROM friendships f
           WHERE f.status = 'ACCEPTED' AND f.deleted_at IS NULL
             AND ((f.user_id = :me AND f.friend_id = n.user_id)
               OR (f.user_id = n.user_id AND f.friend_id = :me))))
       ORDER BY n.updated_at DESC`,
      { me: me.id });
  }

  async setMyNote(me: AuthUser, content: string | null | undefined) {
    const text = (content ?? '').trim();
    if (!text) return this.clearMyNote(me);
    if (text.length > 60) {
      throw new BadRequestException('Note must be 60 characters or fewer');
    }
    await this.oracle.execute(
      `MERGE INTO user_notes n
       USING (SELECT :me AS user_id FROM dual) s
       ON (n.user_id = s.user_id)
       WHEN MATCHED THEN UPDATE SET n.content = :content, n.updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (user_id, content, updated_at)
            VALUES (:me, :content, SYSTIMESTAMP)`,
      { me: me.id, content: text });
    return { saved: true };
  }

  async clearMyNote(me: AuthUser) {
    await this.oracle.execute(`DELETE FROM user_notes WHERE user_id = :me`, { me: me.id });
    return { cleared: true };
  }

  // ---------- helpers ----------
  private async getMessageForUserSafe(me: AuthUser, messageId: number) {
    return this.chat.getMessageForUser(me, messageId) as Promise<{
      id: number; conversation_id: number; poll_id: number | null;
      [k: string]: unknown;
    }>;
  }
}
