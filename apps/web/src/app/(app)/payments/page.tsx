'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface Provider { id: number; code: string; name: string; is_active: number; is_sandbox: number }
interface Payment {
  id: number; payment_number: string; amount_bdt: number; currency?: string; status: string;
  purpose?: string; order_id?: number | null; provider_code?: string; provider_name?: string;
  provider_ref?: string | null; paid_at?: string | null; created_at: string;
}
interface Refund { id: number; payment_id: number; amount_bdt: number; reason?: string; status: string; payment_number?: string; created_at: string }

type Tab = 'history' | 'new' | 'refunds';

export default function PaymentsPage() {
  const [tab, setTab] = useState<Tab>('history');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [history, setHistory] = useState<Payment[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | string | null>(null);

  const [form, setForm] = useState({ providerCode: 'BKASH', amountBdt: '', purpose: 'GENERAL', payerPhone: '', orderId: '' });
  const [refundForm, setRefundForm] = useState<Record<number, { amount: string; reason: string }>>({});

  const load = useCallback(async () => {
    try {
      const [p, h, r] = await Promise.all([
        apiFetch<Provider[]>('/payments/providers'),
        apiFetch<Payment[]>('/payments/history'),
        apiFetch<Refund[]>('/payments/refunds'),
      ]);
      setProviders(p); setHistory(h); setRefunds(r);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function initiate() {
    const amount = Number(form.amountBdt);
    if (!amount || amount <= 0) { setError(new Error('Enter a valid amount.')); return; }
    setBusy('init'); setError(null); setNotice(null);
    try {
      const res = await apiFetch<{ payment: Payment; reused?: boolean }>('/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          providerCode: form.providerCode,
          amountBdt: amount,
          purpose: form.purpose || 'GENERAL',
          payerPhone: form.payerPhone || undefined,
          orderId: form.orderId ? Number(form.orderId) : undefined,
        }),
      });
      setNotice(res.reused ? `Existing payment ${res.payment.payment_number} reused (idempotent).` : `Payment ${res.payment.payment_number} initiated — complete it in the provider sandbox.`);
      setForm({ providerCode: 'BKASH', amountBdt: '', purpose: 'GENERAL', payerPhone: '', orderId: '' });
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function sandboxConfirm(id: number) {
    setBusy(`c${id}`);
    try { await apiFetch(`/payments/${id}/sandbox-confirm`, { method: 'POST' }); await load(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function sandboxFail(id: number) {
    setBusy(`f${id}`);
    try { await apiFetch(`/payments/${id}/fail`, { method: 'POST', body: JSON.stringify({ reason: 'User cancelled in sandbox' }) }); await load(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function requestRefund(p: Payment) {
    const rf = refundForm[p.id] ?? { amount: String(p.amount_bdt), reason: '' };
    const amount = Number(rf.amount);
    if (!amount || amount <= 0) { setError(new Error('Enter a valid refund amount.')); return; }
    if (!rf.reason.trim()) { setError(new Error('Refund reason is required.')); return; }
    setBusy(`r${p.id}`);
    try {
      await apiFetch(`/payments/${p.id}/refund`, { method: 'POST', body: JSON.stringify({ amountBdt: amount, reason: rf.reason }) });
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  if (loading) return <div><PageHeader title={"Finance — Payments"} /><Spinner /></div>;

  return (
    <div>
      <PageHeader title={"Finance — Payments"} />
      <ErrorBox error={error} />
      {notice && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}><Badge tone="ok">Done</Badge> {notice}</div>}

      <Tabs tabs={[
        { id: 'history', label: `History (${history.length})` },
        { id: 'new', label: 'New payment' },
        { id: 'refunds', label: `Refunds (${refunds.length})` },
      ]} active={tab} onChange={setTab} />

      {tab === 'history' && (
        <div>
          {history.length === 0 && <Empty>No payments yet.</Empty>}
          {history.map((p) => (
            <div className="card" key={p.id} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{p.payment_number}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{p.provider_name ?? p.provider_code} · {p.purpose} {p.order_id ? `· order #${p.order_id}` : ''} · {timeAgo(p.created_at)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{fmtBdt(p.amount_bdt)}</strong><br />
                  <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                </div>
              </div>
              {p.status === 'INITIATED' && (
                <div style={{ marginTop: 10, padding: 10, background: 'var(--warn-bg)', borderRadius: 8, fontSize: 13 }}>
                  <Badge tone="warn">SANDBOX</Badge> This payment is in sandbox mode. Confirm or fail it here to simulate the provider callback.
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button className="btn sm" disabled={busy === `c${p.id}`} onClick={() => sandboxConfirm(p.id)}>Simulate success</button>
                    <button className="btn sm ghost" disabled={busy === `f${p.id}`} onClick={() => sandboxFail(p.id)}>Simulate failure</button>
                  </div>
                </div>
              )}
              {p.status === 'PAID' && (
                <div style={{ marginTop: 10 }}>
                  <div className="form-row" style={{ maxWidth: 480 }}>
                    <Field label="Refund amount (৳)"><input className="input" type="number" min={1} max={p.amount_bdt} value={refundForm[p.id]?.amount ?? String(p.amount_bdt)} onChange={(e) => setRefundForm({ ...refundForm, [p.id]: { amount: e.target.value, reason: refundForm[p.id]?.reason ?? '' } })} /></Field>
                    <Field label="Reason"><input className="input" value={refundForm[p.id]?.reason ?? ''} onChange={(e) => setRefundForm({ ...refundForm, [p.id]: { amount: refundForm[p.id]?.amount ?? String(p.amount_bdt), reason: e.target.value } })} /></Field>
                  </div>
                  <button className="btn sm ghost" style={{ marginTop: 8 }} disabled={busy === `r${p.id}`} onClick={() => requestRefund(p)}>Request refund</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'new' && (
        <div className="card" style={{ maxWidth: 520 }}>
          <div className="section-title">Initiate payment</div>
          <p className="muted" style={{ fontSize: 13 }}>
            All providers run in <strong>sandbox mode</strong> — no real money moves. Live bKash/Nagad/Rocket/bank processing requires provider credentials (see docs/EXTERNAL_DEPENDENCIES.md).
          </p>
          <div className="form-grid">
            <Field label="Provider">
              <select className="input" value={form.providerCode} onChange={(e) => setForm({ ...form, providerCode: e.target.value })}>
                {providers.filter((p) => p.is_active).map((p) => <option key={p.code} value={p.code}>{p.name} {p.is_sandbox ? '(sandbox)' : ''}</option>)}
              </select>
            </Field>
            <div className="form-row">
              <Field label="Amount (৳) *"><input className="input" type="number" min={1} value={form.amountBdt} onChange={(e) => setForm({ ...form, amountBdt: e.target.value })} /></Field>
              <Field label="Purpose"><input className="input" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="GENERAL, ORDER, SUBSCRIPTION…" /></Field>
            </div>
            <div className="form-row">
              <Field label="Your bKash/Nagad phone (optional)"><input className="input" value={form.payerPhone} onChange={(e) => setForm({ ...form, payerPhone: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
              <Field label="Order ID (optional)"><input className="input" type="number" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} /></Field>
            </div>
            <button className="btn primary" disabled={busy === 'init' || !Number(form.amountBdt)} onClick={initiate}>
              {busy === 'init' ? 'Initiating…' : 'Initiate payment'}
            </button>
          </div>
        </div>
      )}

      {tab === 'refunds' && (
        <div className="card">
          {refunds.length === 0 && <Empty>No refund requests.</Empty>}
          {refunds.map((r) => (
            <div className="list-item" key={r.id}>
              <div className="who">
                <div className="name">{r.payment_number} — {fmtBdt(r.amount_bdt)}</div>
                <div className="sub">{r.reason} · {timeAgo(r.created_at)}</div>
              </div>
              <Badge tone={statusTone(r.status)}>{r.status}</Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
