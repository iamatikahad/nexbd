'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, statusTone, timeAgo } from '@/components/ui';

interface Faq { id: number; category?: string; question: string; answer: string; sortOrder?: number }
interface Ticket {
  id: number; subject: string; category?: string; status: string; priority?: string;
  createdAt: string; updatedAt?: string; replyCount?: number;
}
interface TicketDetail extends Ticket {
  description?: string;
  replies?: { id: number; isStaff: number; body: string; createdAt: string; authorName?: string }[];
}

type Tab = 'tickets' | 'new' | 'faq';

export default function SupportPage() {
  const [tab, setTab] = useState<Tab>('tickets');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState('');

  const [form, setForm] = useState({ subject: '', category: 'GENERAL', description: '' });

  const load = useCallback(async () => {
    try {
      const [t, f] = await Promise.all([
        apiFetch<Ticket[]>('/support/tickets'),
        apiFetch<Faq[]>('/support/faqs'),
      ]);
      setTickets(t); setFaqs(f);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function openTicket(id: number) {
    try { setDetail(await apiFetch<TicketDetail>(`/support/tickets/${id}`)); }
    catch (e) { setError(e); }
  }

  async function createTicket() {
    if (!form.subject.trim() || !form.description.trim()) {
      setError(new Error('Subject and description are required.')); return;
    }
    setBusy(true); setError(null); setNotice(null);
    try {
      await apiFetch('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: form.subject, category: form.category, message: form.description }),
      });
      setNotice('Ticket created — our team will reply soon.');
      setForm({ subject: '', category: 'GENERAL', description: '' });
      setTab('tickets');
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function sendReply() {
    if (!detail || !reply.trim()) return;
    setBusy(true); setError(null);
    try {
      await apiFetch(`/support/tickets/${detail.id}/replies`, { method: 'POST', body: JSON.stringify({ message: reply }) });
      setReply('');
      await openTicket(detail.id);
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function closeTicket() {
    if (!detail) return;
    setBusy(true); setError(null);
    try {
      await apiFetch(`/support/tickets/${detail.id}/close`, { method: 'POST' });
      await openTicket(detail.id);
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Help & Support"} />
      <ErrorBox error={error} />
      {notice && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}><Badge>Done</Badge> {notice}</div>}

      <Tabs tabs={[
        { id: 'tickets', label: `My tickets (${tickets.length})` },
        { id: 'new', label: 'New ticket' },
        { id: 'faq', label: `FAQ (${faqs.length})` },
      ]} active={tab} onChange={setTab} />

      {tab === 'tickets' && (
        <div className="card">
          {tickets.length === 0 && <Empty>No support tickets. Create one if you need help.</Empty>}
          {tickets.map((t) => (
            <div className="list-item" key={t.id} style={{ cursor: 'pointer' }} onClick={() => openTicket(t.id)}>
              <div className="who">
                <div className="name">#{t.id} {t.subject}</div>
                <div className="sub">{t.category ?? 'GENERAL'} · {t.replyCount ?? 0} replies · updated {timeAgo(t.updatedAt ?? t.createdAt)}</div>
              </div>
              <Badge tone={statusTone(t.status)}>{t.status}</Badge>
            </div>
          ))}
        </div>
      )}

      {tab === 'tickets' && detail && (
        <div className="card" style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="section-title" style={{ margin: 0 }}>#{detail.id} {detail.subject}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Badge tone={statusTone(detail.status)}>{detail.status}</Badge>
              {detail.status !== 'CLOSED' && <button className="btn ghost sm" disabled={busy} onClick={closeTicket}>Close</button>}
            </div>
          </div>
          {detail.description && <p style={{ whiteSpace: 'pre-wrap' }}>{detail.description}</p>}
          <div style={{ marginTop: 12 }}>
            {(detail.replies ?? []).map((r) => (
              <div key={r.id} className="card" style={{ marginBottom: 8, background: r.isStaff ? '#f0f7ff' : 'var(--bg, #fff)' }}>
                <div className="muted" style={{ fontSize: 12 }}>{r.isStaff ? `Support${r.authorName ? ` · ${r.authorName}` : ''}` : (r.authorName ?? 'You')} · {timeAgo(r.createdAt)}</div>
                <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{r.body}</div>
              </div>
            ))}
          </div>
          {detail.status !== 'CLOSED' && (
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input className="input" style={{ flex: 1 }} placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
              <button className="btn sm" disabled={busy || !reply.trim()} onClick={sendReply}>Reply</button>
            </div>
          )}
        </div>
      )}

      {tab === 'new' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <div className="section-title">Create a ticket</div>
          <div className="form-grid">
            <Field label="Subject"><input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
            <Field label="Category">
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {['GENERAL', 'PAYMENT', 'ACCOUNT', 'ORDER', 'TECHNICAL', 'OTHER'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Description"><textarea className="input" rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <button className="btn" disabled={busy} onClick={createTicket}>{busy ? 'Creating…' : 'Submit ticket'}</button>
          </div>
        </div>
      )}

      {tab === 'faq' && (
        <div>
          {faqs.length === 0 && <Empty>No FAQs published yet.</Empty>}
          {faqs.map((f) => (
            <div className="card" key={f.id} style={{ marginBottom: 10 }}>
              <div className="section-title" style={{ fontSize: 15 }}>{f.question}</div>
              <div className="muted" style={{ fontSize: 13 }}>{f.category}</div>
              <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{f.answer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
