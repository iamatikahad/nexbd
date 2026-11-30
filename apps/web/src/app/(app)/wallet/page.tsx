'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface WalletOverview {
  balanceBdt: number; pinSet: boolean; dailySendLimitBdt: number; sentTodayBdt: number; currency: string;
}
interface Txn {
  id: number; type: string; amountBdt: number; balanceAfterBdt: number; status: string;
  note?: string; counterpartyName?: string; createdAt: string;
}

type Tab = 'overview' | 'send' | 'topup' | 'history' | 'pin';

export default function WalletPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [overview, setOverview] = useState<WalletOverview | null>(null);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [sendForm, setSendForm] = useState({ toPhone: '', amountBdt: '', pin: '', note: '' });
  const [topupForm, setTopupForm] = useState({ amountBdt: '', note: '' });
  const [pinForm, setPinForm] = useState({ pin: '', currentPin: '' });

  const load = useCallback(async () => {
    try {
      const [o, t] = await Promise.all([
        apiFetch<WalletOverview>('/wallet'),
        apiFetch<Txn[]>('/wallet/transactions'),
      ]);
      setOverview(o); setTxns(t);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function send() {
    const amount = Number(sendForm.amountBdt);
    if (!sendForm.toPhone.trim() || !amount || amount <= 0 || !sendForm.pin) {
      setError(new Error('Phone, amount and PIN are required.')); return;
    }
    setBusy(true); setError(null); setNotice(null);
    try {
      await apiFetch('/wallet/send', {
        method: 'POST',
        body: JSON.stringify({ toPhone: sendForm.toPhone.trim(), amountBdt: amount, pin: sendForm.pin, note: sendForm.note || undefined }),
      });
      setNotice('Money sent.');
      setSendForm({ toPhone: '', amountBdt: '', pin: '', note: '' });
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function topup() {
    const amount = Number(topupForm.amountBdt);
    if (!amount || amount <= 0) { setError(new Error('Enter a valid amount.')); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      await apiFetch('/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({ amountBdt: amount, note: topupForm.note || undefined }),
      });
      setNotice('Top-up added (sandbox — no real money).');
      setTopupForm({ amountBdt: '', note: '' });
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function savePin() {
    if (!/^\d{4,6}$/.test(pinForm.pin)) { setError(new Error('PIN must be 4-6 digits.')); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      await apiFetch('/wallet/pin', {
        method: 'PUT',
        body: JSON.stringify({ pin: pinForm.pin, currentPin: pinForm.currentPin || undefined }),
      });
      setNotice('Wallet PIN saved.');
      setPinForm({ pin: '', currentPin: '' });
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  if (loading) return <div><PageHeader title={"Finance — Wallet"} /><Spinner /></div>;

  return (
    <div>
      <PageHeader title={"Finance — Wallet"} />
      <ErrorBox error={error} />
      {notice && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}><Badge tone="ok">Done</Badge> {notice}</div>}

      <Tabs tabs={[
        { id: 'overview', label: 'Overview' },
        { id: 'send', label: 'Send' },
        { id: 'topup', label: 'Add money' },
        { id: 'history', label: `History (${txns.length})` },
        { id: 'pin', label: 'PIN' },
      ]} active={tab} onChange={setTab} />

      {tab === 'overview' && overview && (
        <div>
          <div className="card" style={{
            marginBottom: 14, border: 'none',
            background: 'linear-gradient(135deg, #0b7a56, #0a5c40)', color: '#fff',
          }}>
            <div style={{ fontSize: 13, opacity: 0.85 }}>Balance</div>
            <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>{fmtBdt(overview.balanceBdt)}</div>
            <div style={{ fontSize: 13, marginTop: 8, opacity: 0.85 }}>
              Daily send limit {fmtBdt(overview.dailySendLimitBdt)} · sent today {fmtBdt(overview.sentTodayBdt)}
              {!overview.pinSet && ' · PIN not set — required for sending'}
            </div>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            Wallet top-ups are sandbox-only until a licensed payment provider is configured (docs/EXTERNAL_DEPENDENCIES.md).
          </p>
        </div>
      )}

      {tab === 'send' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <div className="section-title">Send money</div>
          <div className="form-grid">
            <Field label="Recipient phone (01XXXXXXXXX)"><input className="input" value={sendForm.toPhone} onChange={(e) => setSendForm({ ...sendForm, toPhone: e.target.value })} /></Field>
            <Field label="Amount (৳)"><input className="input" type="number" min={1} value={sendForm.amountBdt} onChange={(e) => setSendForm({ ...sendForm, amountBdt: e.target.value })} /></Field>
            <Field label="Wallet PIN"><input className="input" type="password" inputMode="numeric" maxLength={6} value={sendForm.pin} onChange={(e) => setSendForm({ ...sendForm, pin: e.target.value })} /></Field>
            <Field label="Note (optional)"><input className="input" value={sendForm.note} onChange={(e) => setSendForm({ ...sendForm, note: e.target.value })} /></Field>
            <button className="btn primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
          </div>
        </div>
      )}

      {tab === 'topup' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <div className="section-title">Add money</div>
          <p className="muted" style={{ fontSize: 13 }}><Badge tone="warn">SANDBOX</Badge> No real money is collected — this simulates a wallet top-up for development.</p>
          <div className="form-grid">
            <Field label="Amount (৳)"><input className="input" type="number" min={1} value={topupForm.amountBdt} onChange={(e) => setTopupForm({ ...topupForm, amountBdt: e.target.value })} /></Field>
            <Field label="Note (optional)"><input className="input" value={topupForm.note} onChange={(e) => setTopupForm({ ...topupForm, note: e.target.value })} /></Field>
            <button className="btn primary" disabled={busy} onClick={topup}>{busy ? 'Adding…' : 'Add money'}</button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="card">
          {txns.length === 0 && <Empty>No transactions yet.</Empty>}
          {txns.map((t) => (
            <div className="list-item" key={t.id}>
              <div className="who">
                <div className="name">{t.type}{t.counterpartyName ? ` · ${t.counterpartyName}` : ''}</div>
                <div className="sub">{t.note ?? ''} {t.note ? '· ' : ''}{timeAgo(t.createdAt)}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, color: t.amountBdt >= 0 ? 'var(--ok, #1a7f37)' : 'var(--danger, #cf222e)' }}>
                  {t.amountBdt >= 0 ? '+' : ''}{fmtBdt(t.amountBdt)}
                </div>
                <Badge tone={statusTone(t.status)}>{t.status}</Badge>
                <div className="muted" style={{ fontSize: 12 }}>bal {fmtBdt(t.balanceAfterBdt)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'pin' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <div className="section-title">Wallet PIN</div>
          <p className="muted" style={{ fontSize: 13 }}>Required to send money. Stored as a bcrypt hash — never in plain text.</p>
          <div className="form-grid">
            <Field label={overview?.pinSet ? 'Current PIN' : 'New PIN'} hint="4-6 digits">
              <input className="input" type="password" inputMode="numeric" maxLength={6} value={pinForm.currentPin} onChange={(e) => setPinForm({ ...pinForm, currentPin: e.target.value })} />
            </Field>
            <Field label={overview?.pinSet ? 'New PIN' : 'Confirm PIN'}>
              <input className="input" type="password" inputMode="numeric" maxLength={6} value={pinForm.pin} onChange={(e) => setPinForm({ ...pinForm, pin: e.target.value })} />
            </Field>
            <button className="btn primary" disabled={busy} onClick={savePin}>{busy ? 'Saving…' : 'Save PIN'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
