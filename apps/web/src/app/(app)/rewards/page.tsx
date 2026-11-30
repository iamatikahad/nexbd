'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Dash { balance: number; level: string; recent: { id: number; points: number; entrytype: string; note: string; balanceafter: number; createdat: string }[] }
interface Entry { id: number; points: number; entrytype: string; reftype: string; note: string; balanceafter: number; createdat: string }
interface Campaign { id: number; name: string; description: string; campaigntype: string; startsat: string; endsat: string; budgetpoints: number; status: string }

export default function RewardsPage() {
  const [tab, setTab] = useState('Overview');
  const [dash, setDash] = useState<Dash | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [redeemOpen, setRedeemOpen] = useState(false); const [pts, setPts] = useState(''); const [note, setNote] = useState('');

  function load() {
    setLoading(true); setError(null);
    Promise.all([
      apiFetch<Dash>('/rewards/dashboard').then(setDash),
      apiFetch<Entry[]>('/rewards/history').then(setHistory).catch(() => setHistory([])),
      apiFetch<Campaign[]>('/rewards/campaigns').then(setCampaigns).catch(() => setCampaigns([])),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []); // eslint-disable-line

  async function redeem() {
    const p = +pts;
    if (!p || p <= 0) { toast('Enter points', 'err'); return; }
    try { await apiFetch('/rewards/redeem', { method: 'POST', body: JSON.stringify({ points: p, note: note || undefined }) }); toast('Redemption recorded'); setRedeemOpen(false); setPts(''); setNote(''); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Redeem failed', 'err'); }
  }

  const lvlTone = (l?: string) => l === 'PLATINUM' || l === 'GOLD' ? 'ok' : l === 'SILVER' ? 'warn' : 'muted';

  return (
    <div>
      <PageHeader title="Rewards" sub="Loyalty points — real ledger entries only">
        <button className="btn primary sm" onClick={() => setRedeemOpen(true)}>Redeem points</button>
      </PageHeader>
      <Tabs tabs={[{id:'Overview',label:'Overview'},{id:'History',label:'History'},{id:'Campaigns',label:'Campaigns'}]} active={tab} onChange={setTab} />
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          {tab === 'Overview' && dash && (
            <>
              <div className="grid-2" style={{ marginTop: 12 }}>
                <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 32, fontWeight: 700 }}>{dash.balance.toLocaleString()}</div><div className="muted">Points balance</div><Badge tone={lvlTone(dash.level)}>{dash.level}</Badge></div>
              </div>
              <div className="card" style={{ marginTop: 12 }}>
                <h4>Recent activity</h4>
                {dash.recent.length === 0 ? <Empty>No activity yet</Empty> : dash.recent.map((r) => (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <span>{r.note || r.entrytype}</span>
                    <span><strong style={{ color: r.points >= 0 ? 'green' : 'red' }}>{r.points >= 0 ? '+' : ''}{r.points}</strong> <span className="muted" style={{ fontSize: 12 }}>bal {r.balanceafter}</span></span>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'History' && (
            <div className="card" style={{ marginTop: 12 }}>
              {history.length === 0 ? <Empty>No point activity yet</Empty> : history.map((h) => (
                <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div><strong style={{ color: h.points >= 0 ? 'green' : 'red' }}>{h.points >= 0 ? '+' : ''}{h.points}</strong> {h.note || h.entrytype}<div className="muted" style={{ fontSize: 12 }}>{h.reftype} · {h.createdat ? new Date(h.createdat).toLocaleDateString() : ''}</div></div>
                  <span className="muted" style={{ fontSize: 12 }}>bal {h.balanceafter}</span>
                </div>
              ))}
            </div>
          )}
          {tab === 'Campaigns' && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {campaigns.length === 0 ? <Empty>No campaigns</Empty> : campaigns.map((c) => (
                <div key={c.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{c.name}</strong><Badge tone={c.status === 'ACTIVE' ? 'ok' : 'muted'}>{c.status}</Badge></div>
                  <div className="muted" style={{ fontSize: 13 }}>{c.description}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{c.campaigntype} · budget {c.budgetpoints?.toLocaleString()} pts</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <Modal open={redeemOpen} onClose={() => setRedeemOpen(false)} title="Redeem points">
        <Field label="Points"><input className="input" type="number" value={pts} onChange={(e) => setPts(e.target.value)} /></Field>
        <Field label="Note (optional)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn primary" onClick={redeem}>Redeem</button>
      </Modal>
    </div>
  );
}
