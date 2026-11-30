import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';

const CATEGORIES = ['GENERAL', 'PAYMENT', 'ORDER', 'ACCOUNT', 'TECHNICAL', 'REPORT_ABUSE'];
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

@Injectable()
export class SupportService {
  constructor(
    private readonly oracle: OracleService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- FAQ ----------
  faqs(category?: string) {
    return this.oracle.query(
      `SELECT id, category, question, answer, sort_order AS sortOrder
       FROM faqs WHERE is_published = 1 ${category ? 'AND category = :cat' : ''}
       ORDER BY category, sort_order, id`,
      category ? { cat: category.toUpperCase() } : {},
    );
  }

  async adminFaqs() {
    return this.oracle.query(`SELECT * FROM faqs ORDER BY category, sort_order, id`);
  }

  async createFaq(body: { category?: string; question: string; answer: string; sortOrder?: number }) {
    if (!body.question || !body.answer) throw new BadRequestException('question and answer required');
    await this.oracle.execute(
      `INSERT INTO faqs (id, category, question, answer, sort_order, is_published, created_at)
       VALUES (faqs_seq.NEXTVAL, :cat, :q, :a, :so, 1, SYSTIMESTAMP)`,
      { cat: (body.category ?? 'GENERAL').toUpperCase(), q: body.question, a: body.answer, so: body.sortOrder ?? 0 },
    );
    return { created: true };
  }

  // ---------- Tickets ----------
  createTicket(me: AuthUser, body: { subject: string; category?: string; priority?: string; message: string }) {
    if (!body.subject || !body.message) throw new BadRequestException('subject and message required');
    const cat = CATEGORIES.includes((body.category ?? '').toUpperCase()) ? body.category!.toUpperCase() : 'GENERAL';
    const pri = PRIORITIES.includes((body.priority ?? '').toUpperCase()) ? body.priority!.toUpperCase() : 'NORMAL';
    return this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO support_tickets (id, user_id, subject, category, status, priority, created_at, updated_at)
         VALUES (support_tickets_seq.NEXTVAL, :u, :s, :cat, 'OPEN', :pri, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { u: me.id, s: body.subject, cat, pri, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      const nid = r.outBinds.newId as number | number[];
      const id = (Array.isArray(nid) ? nid[0] : nid) as number;
      await conn.execute(
        `INSERT INTO support_ticket_replies (id, ticket_id, author_id, is_staff, body, created_at)
         VALUES (ticket_replies_seq.NEXTVAL, :t, :u, 0, :b, SYSTIMESTAMP)`,
        { t: id, u: me.id, b: body.message },
      );
      return { id, status: 'OPEN' };
    });
  }

  private mapTicket(r: Record<string, unknown>) {
    const pick = (...keys: string[]) =>
      keys.flatMap((k) => [r[k], r[k.toLowerCase()], r[k.toUpperCase()]]).find((v) => v !== undefined);
    return {
      id: pick('id'), subject: pick('subject'), category: pick('category'), status: pick('status'),
      priority: pick('priority'), description: pick('description'),
      createdAt: pick('createdAt', 'createdat'), updatedAt: pick('updatedAt', 'updatedat'),
      replyCount: pick('replyCount', 'replycount'),
      userName: pick('userName', 'username2', 'username'), userUsername: pick('userUsername', 'userusername'),
    };
  }

  async listTickets(me: AuthUser) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, subject, category, status, priority, created_at AS createdAt, updated_at AS updatedAt,
              (SELECT COUNT(*) FROM support_ticket_replies r WHERE r.ticket_id = support_tickets.id) AS replyCount
       FROM support_tickets WHERE user_id = :u ORDER BY id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
    return rows.map((r) => this.mapTicket(r));
  }

  async getTicket(me: AuthUser, id: number) {
    const tickets = await this.oracle.query<Record<string, unknown>>(
      `SELECT id, user_id, subject, category, status, priority, description,
              created_at AS createdAt, updated_at AS updatedAt
       FROM support_tickets WHERE id = :id`, { id });
    const t = tickets[0];
    if (!t) throw new NotFoundException('Ticket not found');
    const isStaff = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const ownerId = Number(t.user_id ?? t.USER_ID ?? 0);
    if (ownerId !== me.id && !isStaff) throw new NotFoundException('Ticket not found');
    const replies = await this.oracle.query(
      `SELECT r.id, r.is_staff AS isStaff, r.body, r.created_at AS createdAt,
              u.display_name AS authorName, u.username AS authorUsername
       FROM support_ticket_replies r JOIN users u ON u.id = r.author_id
       WHERE r.ticket_id = :id ORDER BY r.id`,
      { id },
    );
    const mapped = replies.map((r) => {
      const x = r as Record<string, unknown>;
      const p = (...keys: string[]) => keys.flatMap((k) => [x[k], x[k.toLowerCase()], x[k.toUpperCase()]]).find((v) => v !== undefined);
      return { id: p('id'), isStaff: p('isStaff', 'isstaff'), body: p('body'), createdAt: p('createdAt', 'createdat'), authorName: p('authorName', 'authorname'), authorUsername: p('authorUsername', 'authorusername') };
    });
    return { ...this.mapTicket(t), replies: mapped };
  }

  async reply(me: AuthUser, ticketId: number, body: string) {
    if (!body?.trim()) throw new BadRequestException('message required');
    const tickets = await this.oracle.query<{ user_id: number; status: string }>(
      `SELECT user_id, status FROM support_tickets WHERE id = :id`, { ticketId });
    const t = tickets[0];
    if (!t) throw new NotFoundException('Ticket not found');
    const isStaff = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    if (Number(t.user_id) !== me.id && !isStaff) throw new NotFoundException('Ticket not found');
    if (t.status === 'CLOSED') throw new BadRequestException('Ticket is closed');
    const isStaffReply = isStaff && Number(t.user_id) !== me.id ? 1 : 0;
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO support_ticket_replies (id, ticket_id, author_id, is_staff, body, created_at)
         VALUES (ticket_replies_seq.NEXTVAL, :t, :u, :s, :b, SYSTIMESTAMP)`,
        { t: ticketId, u: me.id, s: isStaffReply, b: body },
      );
      await conn.execute(
        `UPDATE support_tickets SET status = :st, updated_at = SYSTIMESTAMP WHERE id = :id`,
        { st: isStaffReply ? 'IN_PROGRESS' : t.status, id: ticketId },
      );
    });
    if (isStaffReply) {
      this.notifications.create(Number(t.user_id), 'SUPPORT', 'Support replied',
        `New reply on ticket #${ticketId}`, `/support?ticket=${ticketId}`).catch(() => undefined);
    }
    return { ok: true };
  }

  async closeTicket(me: AuthUser, id: number) {
    const tickets = await this.oracle.query<{ user_id: number }>(
      `SELECT user_id FROM support_tickets WHERE id = :id`, { id });
    const t = tickets[0];
    if (!t) throw new NotFoundException('Ticket not found');
    const isStaff = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    if (Number(t.user_id) !== me.id && !isStaff) throw new NotFoundException('Ticket not found');
    await this.oracle.execute(
      `UPDATE support_tickets SET status = 'CLOSED', closed_at = SYSTIMESTAMP, updated_at = SYSTIMESTAMP WHERE id = :id`,
      { id });
    return { status: 'CLOSED' };
  }

  // ---------- Admin ----------
  adminTickets(status?: string) {
    return this.oracle.query(
      `SELECT t.id, t.subject, t.category, t.status, t.priority, t.created_at AS createdAt, t.updated_at AS updatedAt,
              u.display_name AS userName, u.username AS userUsername,
              (SELECT COUNT(*) FROM support_ticket_replies r WHERE r.ticket_id = t.id) AS replyCount
       FROM support_tickets t JOIN users u ON u.id = t.user_id
       ${status ? 'WHERE t.status = :st' : ''} ORDER BY t.id DESC FETCH FIRST 200 ROWS ONLY`,
      status ? { st: status.toUpperCase() } : {},
    );
  }

  async adminSetStatus(me: AuthUser, id: number, status: string) {
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    const rows = await this.oracle.query<{ user_id: number }>(
      `SELECT user_id FROM support_tickets WHERE id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Ticket not found');
    await this.oracle.execute(
      `UPDATE support_tickets SET status = :st, updated_at = SYSTIMESTAMP,
         closed_at = CASE WHEN :st2 = 'CLOSED' THEN SYSTIMESTAMP ELSE closed_at END
       WHERE id = :id`,
      { st: status, st2: status, id });
    this.notifications.create(rows[0].user_id, 'SUPPORT', 'Ticket updated',
      `Ticket #${id} is now ${status}`, `/support?ticket=${id}`).catch(() => undefined);
    return { status };
  }
}
