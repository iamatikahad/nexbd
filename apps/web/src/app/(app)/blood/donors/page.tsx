'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Avatar, Badge, Empty, ErrorBox, Field, PageHeader, Spinner, statusTone } from '@/components/ui';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const AVAIL = ['AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'RECOVERY_PERIOD', 'NOT_ACCEPTING_REQUESTS', 'INACTIVE'];

interface Donor {
  id: number; name: string; avatarUrl?: string; bloodGroup: string;
  availability: string; status: string; districtName?: string; upazilaName?: string;
  division?: string; orgName?: string; donationCount: number; lastDonatedAt?: string;
  lat?: number; lng?: number; canContact: boolean;
}
interface District { id: number; nameen: string; division?: string }
interface Upazila { id: number; districtid: number; nameen: string }
interface Rec { bloodGroup: string; compatibleGroups: string[]; items: (Donor & { score: number; reasons: string[] })[] }

export default function DonorSearchPage() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [upazilas, setUpazilas] = useState<Upazila[]>([]);
  const [f, setF] = useState({ bloodGroup: '', districtId: '', upazilaId: '', availability: '', status: 'VERIFIED', page: 1 });
  const [result, setResult] = useState<{ items: Donor[]; total: number } | null>(null);
  const [rec, setRec] = useState<Rec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => { apiFetch<District[]>('/geo/districts').then(setDistricts).catch(() => {}); }, []);
  useEffect(() => {
    if (!f.districtId) { setUpazilas([]); return; }
    apiFetch<Upazila[]>(`/geo/upazilas?districtId=${f.districtId}`).then(setUpazilas).catch(() => setUpazilas([]));
  }, [f.districtId]);

  function search(page = 1) {
    setLoading(true); setError(null);
    const p = new URLSearchParams();
    if (f.bloodGroup) p.set('bloodGroup', f.bloodGroup);
    if (f.districtId) p.set('districtId', f.districtId);
    if (f.upazilaId) p.set('upazilaId', f.upazilaId);
    if (f.availability) p.set('availability', f.availability);
    if (f.status) p.set('status', f.status);
    p.set('page', String(page)); p.set('limit', '20');
    apiFetch<{ items: Donor[]; total: number }>(`/blood/donors/search?${p}`)
      .then(setResult).catch(setError).finally(() => setLoading(false));
  }

  function recommend() {
    if (!f.bloodGroup) return;
    setLoading(true); setError(null); setRec(null);
    const p = new URLSearchParams({ bloodGroup: f.bloodGroup, limit: '10' });
    if (f.districtId) p.set('districtId', f.districtId);
    apiFetch<Rec>(`/blood/donors/recommend?${p}`)
      .then(setRec).catch(setError).finally(() => setLoading(false));
  }

  useEffect(() => { search(); }, []); // eslint-disable-line

  const pages = result ? Math.ceil(result.total / 20) : 0;

  return (
    <div>
      <PageHeader title="Find Blood Donors" sub="Search verified donors by group, location & availability">
        <Link href="/blood/requests/new" className="btn primary sm">Request blood</Link>
      </PageHeader>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="grid-3">
          <Field label="Blood group">
            <select className="input" value={f.bloodGroup} onChange={(e) => setF({ ...f, bloodGroup: e.target.value })}>
              <option value="">All groups</option>{BLOOD.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="District">
            <select className="input" value={f.districtId} onChange={(e) => setF({ ...f, districtId: e.target.value, upazilaId: '' })}>
              <option value="">All districts</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.nameen}</option>)}
            </select>
          </Field>
          <Field label="Upazila">
            <select className="input" value={f.upazilaId} onChange={(e) => setF({ ...f, upazilaId: e.target.value })} disabled={!f.districtId}>
              <option value="">All upazilas</option>
              {upazilas.map((u) => <option key={u.id} value={u.id}>{u.nameen}</option>)}
            </select>
          </Field>
          <Field label="Availability">
            <select className="input" value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })}>
              <option value="">Any</option>{AVAIL.map((a) => <option key={a} value={a}>{a.replace(/_/g, ' ').toLowerCase()}</option>)}
            </select>
          </Field>
          <Field label="Verification">
            <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option value="">Any</option>
              <option value="VERIFIED">Verified</option>
              <option value="PENDING">Pending</option>
            </select>
          </Field>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={() => search(1)}>Search</button>
          <button className="btn" onClick={recommend} disabled={!f.bloodGroup}>Smart recommendations</button>
          {result && <span className="muted" style={{ fontSize: 13 }}>{result.total} donors</span>}
        </div>
      </div>

      {rec && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>Recommended donors for {rec.bloodGroup}</h3>
          <p className="muted" style={{ fontSize: 12 }}>Compatible groups: {rec.compatibleGroups.join(', ')}. Recommendations are rule-based and never replace medical screening.</p>
          {rec.items.length === 0 ? <Empty>No recommended donors</Empty> : rec.items.map((d) => (
            <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div className="row" style={{ gap: 10 }}>
                <Avatar name={d.name} src={d.avatarUrl} size="sm" />
                <div>
                  <strong>{d.name}</strong> <Badge tone="danger">{d.bloodGroup}</Badge>
                  <div className="muted" style={{ fontSize: 12 }}>{[d.upazilaName, d.districtName].filter(Boolean).join(', ')} · {d.donationCount} donations</div>
                  <div className="muted" style={{ fontSize: 11 }}>{d.reasons.join(' · ')}</div>
                </div>
              </div>
              <Badge tone="ok">{d.score}</Badge>
            </div>
          ))}
        </div>
      )}

      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="grid-2">
          {result && result.items.length === 0 ? <Empty>No donors match your filters</Empty> : result?.items.map((d) => (
            <div key={d.id} className="card">
              <div className="row" style={{ gap: 10, marginBottom: 8 }}>
                <Avatar name={d.name} src={d.avatarUrl} size="md" />
                <div>
                  <strong>{d.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{[d.upazilaName, d.districtName].filter(Boolean).join(', ') || 'Location hidden'}</div>
                </div>
              </div>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Badge tone="danger">{d.bloodGroup}</Badge>
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                <Badge tone="muted">{d.availability.replace(/_/g, ' ').toLowerCase()}</Badge>
                {d.orgName && <Badge tone="muted">{d.orgName}</Badge>}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                {d.donationCount} verified donation{d.donationCount === 1 ? '' : 's'}
                {d.lastDonatedAt ? ` · last ${new Date(d.lastDonatedAt).toLocaleDateString()}` : ''}
              </div>
              {d.canContact && <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Accepts emergency alerts — contact via a blood request</div>}
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn sm" disabled={f.page <= 1} onClick={() => { const p = f.page - 1; setF({ ...f, page: p }); search(p); }}>← Prev</button>
          <span className="muted" style={{ alignSelf: 'center' }}>Page {f.page} of {pages}</span>
          <button className="btn sm" disabled={f.page >= pages} onClick={() => { const p = f.page + 1; setF({ ...f, page: p }); search(p); }}>Next →</button>
        </div>
      )}
    </div>
  );
}
