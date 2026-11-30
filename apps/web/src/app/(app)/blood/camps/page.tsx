'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, statusTone, timeAgo, toast } from '@/components/ui';

interface Camp {
  id: number; title: string; description?: string; campdate: string; starttime?: string;
  endtime?: string; venue?: string; address?: string; districtname?: string; upazilaname?: string;
  contactname?: string; contactphone?: string; capacity?: number; status: string;
  orgname?: string; registered: number; createdat: string;
}
interface Reg { id: number; status: string }
interface CampDetail extends Camp { registrations: { id: number; displayname?: string; status: string; checkedinat?: string }[]; myRegistration: Reg | null }

export default function CampsPage() {
  const [items, setItems] = useState<Camp[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [upcoming, setUpcoming] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [detail, setDetail] = useState<CampDetail | null>(null);

  function load(p = page, up = upcoming) {
    setLoading(true); setError(null);
    apiFetch<{ items: Camp[]; total: number }>(`/blood/camps?page=${p}&limit=20${up ? '&upcoming=1' : ''}`)
      .then((r) => { setItems(r.items); setTotal(r.total); setPage(p); })
      .catch(setError).finally(() => setLoading(false));
  }
  useEffect(() => { load(1, upcoming); }, [upcoming]);

  async function openDetail(id: number) {
    try { setDetail(await apiFetch<CampDetail>(`/blood/camps/${id}`)); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function register(id: number) {
    try { await apiFetch(`/blood/camps/${id}/register`, { method: 'POST' }); toast('Registered for camp'); openDetail(id); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function cancelReg(id: number) {
    try { await apiFetch(`/blood/camps/${id}/cancel-registration`, { method: 'POST' }); toast('Registration cancelled'); openDetail(id); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  const pages = Math.ceil(total / 20);

  return (
    <div>
      <PageHeader title="Donation Camps" sub="Upcoming blood donation camps across Bangladesh">
        <button className={`btn sm ${upcoming ? 'primary' : ''}`} onClick={() => setUpcoming(true)}>Upcoming</button>
        <button className={`btn sm ${!upcoming ? 'primary' : ''}`} onClick={() => setUpcoming(false)}>All</button>
      </PageHeader>

      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : items.length === 0 ? <Empty>No camps found</Empty> : (
        <div className="grid-2">
          {items.map((c) => (
            <div key={c.id} className="card" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
              onClick={() => openDetail(c.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(c.id); } }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>{c.title}</strong>
                <Badge tone={statusTone(c.status)}>{c.status}</Badge>
              </div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                {new Date(c.campdate).toLocaleDateString()}{c.starttime ? ` ${c.starttime}` : ''} · {c.venue ?? c.districtname ?? ''}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {c.orgname ?? ''} · {c.registered}/{c.capacity ?? '∞'} registered
              </div>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn sm" disabled={page <= 1} onClick={() => load(page - 1)}>← Prev</button>
          <span className="muted">Page {page} of {pages}</span>
          <button className="btn sm" disabled={page >= pages} onClick={() => load(page + 1)}>Next →</button>
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.title} wide>
        {detail && (
          <>
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <Badge tone={statusTone(detail.status)}>{detail.status}</Badge>
              {detail.orgname && <Badge tone="muted">{detail.orgname}</Badge>}
            </div>
            <div className="grid-2" style={{ marginBottom: 10 }}>
              <div><span className="muted">Date</span><div>{new Date(detail.campdate).toLocaleDateString()} {detail.starttime ?? ''}{detail.endtime ? `–${detail.endtime}` : ''}</div></div>
              <div><span className="muted">Venue</span><div>{detail.venue || '—'}</div></div>
              <div><span className="muted">Location</span><div>{[detail.upazilaname, detail.districtname].filter(Boolean).join(', ') || '—'}</div></div>
              <div><span className="muted">Contact</span><div>{detail.contactname || '—'}{detail.contactphone ? ` · ${detail.contactphone}` : ''}</div></div>
              <div><span className="muted">Capacity</span><div>{detail.registered}/{detail.capacity ?? '∞'}</div></div>
            </div>
            {detail.description && <p>{detail.description}</p>}
            {detail.myRegistration ? (
              <div className="row" style={{ gap: 8 }}>
                <Badge tone={detail.myRegistration.status === 'REGISTERED' ? 'ok' : 'muted'}>You are {detail.myRegistration.status.toLowerCase()}</Badge>
                {detail.myRegistration.status === 'REGISTERED' && <button className="btn sm" onClick={() => cancelReg(detail.id)}>Cancel registration</button>}
              </div>
            ) : ['APPROVED', 'PUBLISHED'].includes(detail.status) ? (
              <button className="btn primary" onClick={() => register(detail.id)}>Register for this camp</button>
            ) : null}
            <h4>Participants ({detail.registrations.length})</h4>
            {detail.registrations.length === 0 ? <Empty>No registrations yet</Empty> : detail.registrations.slice(0, 30).map((r) => (
              <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{r.displayname ?? `User`}</span>
                <span className="row" style={{ gap: 6 }}>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.checkedinat && <span className="muted" style={{ fontSize: 11 }}>{timeAgo(r.checkedinat)}</span>}
                </span>
              </div>
            ))}
          </>
        )}
      </Modal>
    </div>
  );
}
