'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, statusTone, timeAgo } from '@/components/ui';

interface Req {
  id: number; patientname: string; bloodgroup: string; unitsneeded: number;
  status: string; isemergency: number; priority: string; requireddate?: string;
  hospitalname?: string; districtname?: string; createdat: string; requestername?: string;
}

const SCOPES = [
  { id: 'all', label: 'All' },
  { id: 'mine', label: 'My requests' },
  { id: 'hospital', label: 'Hospital' },
  { id: 'org', label: 'Organization' },
];

export default function RequestsPage() {
  const [scope, setScope] = useState('all');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<Req[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  function load(p = page, s = scope, st = status) {
    setLoading(true); setError(null);
    const q = new URLSearchParams({ page: String(p), limit: '20' });
    if (s !== 'all') q.set('scope', s);
    if (st) q.set('status', st);
    apiFetch<{ items: Req[]; total: number }>(`/blood/requests?${q}`)
      .then((r) => { setItems(r.items); setTotal(r.total); setPage(p); })
      .catch(setError)
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(1, scope, status); }, [scope, status]); // eslint-disable-line

  const pages = Math.ceil(total / 20);

  return (
    <div>
      <PageHeader title="Blood Requests" sub="Create, track and respond to blood requests">
        <Link href="/blood/requests/new" className="btn primary sm">+ New request</Link>
      </PageHeader>

      <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        {SCOPES.map((s) => (
          <button key={s.id} className={`btn sm ${scope === s.id ? 'primary' : ''}`} onClick={() => setScope(s.id)}>{s.label}</button>
        ))}
        <select className="input" style={{ maxWidth: 180 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {['PENDING', 'PENDING_VERIFICATION', 'APPROVED', 'SEARCHING', 'DONOR_FOUND', 'DONOR_ACCEPTED', 'DONATION_ARRANGED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : items.length === 0 ? <Empty>No blood requests</Empty> : (
        <div className="card">
          {items.map((r) => (
            <Link key={r.id} href={`/blood/requests/${r.id}`} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border)', textDecoration: 'none', color: 'inherit' }}>
              <div>
                <strong>#{r.id}</strong> {r.patientname} <Badge tone="danger">{r.bloodgroup}</Badge> ×{r.unitsneeded}
                {r.isemergency ? <Badge tone="warn">EMERGENCY</Badge> : null}
                <div className="muted" style={{ fontSize: 12 }}>
                  {r.hospitalname ?? ''}{r.districtname ? ` · ${r.districtname}` : ''} · {r.requestername ?? ''} · {timeAgo(r.createdat)}
                </div>
              </div>
              <Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
            </Link>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn sm" disabled={page <= 1} onClick={() => load(page - 1)}>← Prev</button>
          <span className="muted" style={{ alignSelf: 'center' }}>Page {page} of {pages}</span>
          <button className="btn sm" disabled={page >= pages} onClick={() => load(page + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}
