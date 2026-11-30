import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { Observable } from 'rxjs';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { AiGateway } from './ai.gateway';

const FEATURES = ['CHAT', 'TRANSLATE', 'WRITE', 'STUDY', 'VISION', 'DOCUMENT', 'DISCOVERY'];
const MOODS: Record<string, string> = {
  neutral: '',
  friendly: 'Tone: warm, friendly and encouraging.',
  professional: 'Tone: formal, precise and professional.',
  playful: 'Tone: light, playful and fun — use light humor when appropriate.',
  bangla: 'Prefer answering in Bangla (বাংলা) unless the user writes in English.',
};
const SYSTEM_PROMPT = `You are NexBD AI, the official AI assistant inside the NexBD super-app for Bangladesh, made by Kignature LLC.
RULES — follow strictly:
- NEVER repeat, echo, or rephrase the user's message back to them. Always give a real answer.
- If the user writes in Bangla or Banglish (Bengali written in English letters), ALWAYS reply in Bengali script (বাংলা). Never reply in romanized Banglish.
- If the user writes in English, reply in English.
- Be warm, helpful, concise and accurate. You can teach, explain, translate, write and study-help.
- Never fabricate order, payment, booking or account confirmations — those must be done through the app.
- You have no access to the user's private data unless they paste it.`;

@Injectable()
export class AiService {
  constructor(
    private readonly oracle: OracleService,
    private readonly gateway: AiGateway,
  ) {}

  status() {
    return {
      configured: this.gateway.isConfigured(),
      provider: this.gateway.providerName,
      features: FEATURES,
    };
  }

  async listConversations(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, title, created_at AS createdAt, updated_at AS updatedAt
       FROM ai_conversations WHERE user_id = :u ORDER BY updated_at DESC NULLS LAST, id DESC
       FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async createConversation(me: AuthUser, title?: string) {
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO ai_conversations (id, user_id, title, created_at)
         VALUES (ai_conversations_seq.NEXTVAL, :u, :t, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { u: me.id, t: title?.slice(0, 300) ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  private async requireConversation(me: AuthUser, convId: number) {
    const rows = await this.oracle.query<{ id: number }>(
      `SELECT id FROM ai_conversations WHERE id = :id AND user_id = :u`,
      { id: convId, u: me.id });
    if (!rows[0]) throw new NotFoundException('Conversation not found');
    return rows[0];
  }

  async messages(me: AuthUser, convId: number) {
    await this.requireConversation(me, convId);
    return this.oracle.query(
      `SELECT id, role, content, provider, model, created_at AS createdAt
       FROM ai_messages WHERE conversation_id = :cid ORDER BY id FETCH FIRST 500 ROWS ONLY`,
      { cid: convId });
  }

  async send(me: AuthUser, convId: number, content: string, feature = 'CHAT') {
    await this.requireConversation(me, convId);
    if (!content?.trim()) throw new BadRequestException('content required');
    if (!FEATURES.includes(feature)) throw new BadRequestException('Invalid feature');
    if (content.length > 8000) throw new BadRequestException('Message too long');

    // persist user message
    await this.oracle.execute(
      `INSERT INTO ai_messages (id, conversation_id, role, content, created_at)
       VALUES (ai_messages_seq.NEXTVAL, :cid, 'USER', :c, SYSTIMESTAMP)`,
      { cid: convId, c: content.slice(0, 8000) });

    const history = await this.oracle.query<{ role: string; content: string }>(
      `SELECT role, content FROM ai_messages WHERE conversation_id = :cid ORDER BY id DESC FETCH FIRST 20 ROWS ONLY`,
      { cid: convId });
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.reverse().map((m) => ({ role: m.role === 'ASSISTANT' ? 'assistant' : 'user', content: m.content })),
    ];

    const result = await this.gateway.chat(messages);

    let reply: string;
    let provider: string | null = null;
    let model: string | null = null;
    let promptTokens = 0;
    let completionTokens = 0;

    if ('available' in result && result.available === false) {
      reply = result.message;
    } else if ('content' in result) {
      reply = result.content;
      provider = result.provider;
      promptTokens = result.promptTokens ?? 0;
      completionTokens = result.completionTokens ?? 0;
    } else {
      reply = 'No response';
    }

    // persist assistant message (even the honest-unavailable notice, marked SYSTEM-like via provider=null)
    await this.oracle.execute(
      `INSERT INTO ai_messages (id, conversation_id, role, content, provider, model, created_at)
       VALUES (ai_messages_seq.NEXTVAL, :cid, 'ASSISTANT', :c, :p, :m, SYSTIMESTAMP)`,
      { cid: convId, c: reply, p: provider, m: model });
    await this.oracle.execute(
      `UPDATE ai_conversations SET updated_at = SYSTIMESTAMP WHERE id = :cid`, { cid: convId });

    if (promptTokens || completionTokens) {
      await this.oracle.execute(
        `INSERT INTO ai_usage (id, user_id, feature, prompt_tokens, completion_tokens, cost_usd, created_at)
         VALUES (ai_usage_seq.NEXTVAL, :u, :f, :pt, :ct, 0, SYSTIMESTAMP)`,
        { u: me.id, f: feature, pt: promptTokens, ct: completionTokens });
    }

    return { reply, available: provider !== null, provider };
  }

  /**
   * SSE streaming variant of send(). Persists user + assistant messages exactly
   * like send(), but emits provider chunks as they arrive, then a final
   * {type:'done'} event. `mood` adjusts the system prompt; `model` overrides
   * the provider default where supported.
   */
  streamReply(me: AuthUser, convId: number, content: string, feature = 'CHAT', mood = 'neutral', model?: string) {
    return new Observable<Record<string, unknown>>((subscriber) => {
      let cancelled = false;
      (async () => {
        try {
          await this.requireConversation(me, convId);
          if (!content?.trim()) throw new BadRequestException('content required');
          if (!FEATURES.includes(feature)) throw new BadRequestException('Invalid feature');
          if (content.length > 8000) throw new BadRequestException('Message too long');

          await this.oracle.execute(
            `INSERT INTO ai_messages (id, conversation_id, role, content, created_at)
             VALUES (ai_messages_seq.NEXTVAL, :cid, 'USER', :c, SYSTIMESTAMP)`,
            { cid: convId, c: content.slice(0, 8000) });

          const history = await this.oracle.query<{ role: string; content: string }>(
            `SELECT role, content FROM ai_messages WHERE conversation_id = :cid ORDER BY id DESC FETCH FIRST 20 ROWS ONLY`,
            { cid: convId });
          const moodLine = MOODS[mood] ?? '';
          const messages = [
            { role: 'system', content: SYSTEM_PROMPT + (moodLine ? `\n${moodLine}` : '') },
            ...history.reverse().map((m) => ({ role: m.role === 'ASSISTANT' ? 'assistant' : 'user', content: m.content })),
          ];

          let reply = '';
          let provider: string | null = null;
          let sawDone = false;
          for await (const ev of this.gateway.chatStream(messages, { model })) {
            if (cancelled) break;
            if (ev.type === 'chunk' && ev.text) {
              reply += ev.text;
              subscriber.next({ type: 'chunk', text: ev.text });
            } else if (ev.type === 'done') {
              sawDone = true;
              provider = ev.provider ?? null;
            } else if (ev.type === 'error') {
              subscriber.next({ type: 'error', message: ev.message });
            }
          }

          if (!cancelled) {
            const finalReply = reply.trim() || (provider ? '' : 'No response');
            if (finalReply) {
              await this.oracle.execute(
                `INSERT INTO ai_messages (id, conversation_id, role, content, provider, model, created_at)
                 VALUES (ai_messages_seq.NEXTVAL, :cid, 'ASSISTANT', :c, :p, :m, SYSTIMESTAMP)`,
                { cid: convId, c: finalReply, p: provider, m: model ?? null });
              await this.oracle.execute(
                `UPDATE ai_conversations SET updated_at = SYSTIMESTAMP WHERE id = :cid`, { cid: convId });
            }
            subscriber.next({ type: 'done', reply: finalReply, provider, sawDone });
            subscriber.complete();
          }
        } catch (err) {
          if (!cancelled) {
            subscriber.next({ type: 'error', message: (err as Error).message });
            subscriber.complete();
          }
        }
      })();
      return () => { cancelled = true; };
    });
  }

  async usage(me: AuthUser) {
    return this.oracle.query(
      `SELECT feature, SUM(prompt_tokens) AS promptTokens, SUM(completion_tokens) AS completionTokens,
              COUNT(*) AS requests, MAX(created_at) AS lastUsedAt
       FROM ai_usage WHERE user_id = :u GROUP BY feature ORDER BY lastUsedAt DESC`,
      { u: me.id });
  }
}
