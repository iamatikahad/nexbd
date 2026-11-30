'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Avatar, Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, statusTone, timeAgo, toast } from '@/components/ui';

interface Response {
  id: number; donorid: number; response: string; message?: string; respondedat?: string; ismine?: number;
  donorname?: string; donoravatar?: string; bloodgroup?: string; donordistrict?: string;
}
interface Req {
  id: number; patientname: string; bloodgroup: string; unitsneeded: number; component: string;
  requesttype: string; status: string; isemergency: number; priority: string;
  hospitalname?: string; hospitaladdress?: string; districtname?: string; upazilaname?: string;
  requireddate?: string; requiredtime?: string; contactperson?: string; contactphone?: string;
  notes?: string; requesterrelation?: string; requestername?: string; createdat: string;
  alertsentat?: string; responses: Response[];
}

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [req, setReq] = useState<Req | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [responding, setResponding] = useState<'ACCEPTED' | 'DECLINED' | null>(null);
  const [msg, setMsg] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignId, setAssignId] = useState('');
  const [donationOpen, setDonationOpen] = useState(false);
  const [donation, setDonation] = useState<Record<string, unknown>>({});

  function load() {
    setLoading(true); setError(null);
    apiFetch<Req>(`/blood/requests/${id}`).then(setReq).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, [id]);

  const open = req && !['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(req.status);
  const myResponse = req?.responses.find((r) => r.ismine && (r.response === 'ACCEPTED' || r.response === 'ASSIGNED'));

  async function respond(response: 'ACCEPTED' | 'DECLINED') {
    try {
      await apiFetch(`/blood/requests/${id}/respond`, { method: 'POST', body: JSON.stringify({ response, message: msg || undefined }) });
      toast(response === 'ACCEPTED' ? 'You accepted this request' : 'Request declined');
      setResponding(null); setMsg(''); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function act(path: string, body?: unknown) {
    try {
      await apiFetch(`/blood/requests/${id}/${path}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      toast('Done'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function recordDonation() {
    try {
      await apiFetch('/blood/donations', {
        method: 'POST',
        body: JSON.stringify({
          donorId: Number(donation.donorId), requestId: Number(id),
          bloodGroup: req?.bloodgroup, donatedAt: donation.donatedAt || undefined,
          hospitalName: donation.hospitalName || req?.hospitalname || undefined,
          donationCenter: donation.donationCenter || undefined,
          component: req?.component, notes: donation.notes || undefined,
        }),
      });
      toast('Donation recorded — pending verification');
      setDonationOpen(false); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (loading) return <div><PageHeader title={`Request #${id}`} /><Spinner /></div>;
  if (error || !req) return <div><PageHeader title="Request" /><ErrorBox error={error ?? new Error('Not found')} /></div>;

  return (
    <div>
      <PageHeader title={`Blood Request #${req.id}`} sub={`Created ${timeAgo(req.createdat)} by ${req.requestername ?? 'a member'}`}>
        {open && <button className="btn sm" onClick={() => act('cancel')}>Cancel request</button>}
        {open && <button className="btn sm" onClick={() => setAssignOpen(true)}>Assign donor</button>}
        {req.status === 'DONOR_ACCEPTED' || req.status === 'DONATION_ARRANGED' ? <button className="btn primary sm" onClick={() => { setDonation({ donorId: myResponse?.donorid ?? '' }); setDonationOpen(true); }}>Record donation</button> : null}
      </PageHeader>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <Badge tone="danger">{req.bloodgroup}</Badge>
          <Badge tone={statusTone(req.status)}>{req.status.replace(/_/g, ' ')}</Badge>
          {req.isemergency ? <Badge tone="warn">EMERGENCY</Badge> : null}
          <Badge tone="muted">{req.priority}</Badge>
          {req.alertsentat && <Badge tone="ok">Alert sent</Badge>}
        </div>
        <div className="grid-2">
          <div><span className="muted">Patient</span><div>{req.patientname}{req.requesterrelation ? ` (${req.requesterrelation})` : ''}</div></div>
          <div><span className="muted">Units / component</span><div>{req.unitsneeded} × {req.component.replace(/_/g, ' ')}</div></div>
          <div><span className="muted">Hospital</span><div>{req.hospitalname || '—'}{req.hospitaladdress ? ` — ${req.hospitaladdress}` : ''}</div></div>
          <div><span className="muted">Location</span><div>{[req.upazilaname, req.districtname].filter(Boolean).join(', ') || '—'}</div></div>
          <div><span className="muted">Required</span><div>{req.requireddate ? new Date(req.requireddate).toLocaleDateString() : 'ASAP'}{req.requiredtime ? ` ${req.requiredtime}` : ''}</div></div>
          <div><span className="muted">Contact</span><div>{req.contactperson || '—'}{req.contactphone ? ` · ${req.contactphone}` : ''}</div></div>
        </div>
        {req.notes && <div style={{ marginTop: 10 }}><span className="muted">Notes</span><div>{req.notes}</div></div>}
      </div>

      {/* donor response actions */}
      {open && !myResponse && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>Are you a compatible donor?</h3>
          <Field label="Message (optional)"><input className="input" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. I can donate this evening" /></Field>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" onClick={() => setResponding('ACCEPTED')}>Accept request</button>
            <button className="btn" onClick={() => setResponding('DECLINED')}>Decline</button>
          </div>
        </div>
      )}
      {myResponse && (
        <div className="card" style={{ marginBottom: 12 }}>
          <Badge tone={myResponse.response === 'ASSIGNED' || myResponse.response === 'ACCEPTED' ? 'ok' : 'warn'}>You {myResponse.response.toLowerCase()} this request</Badge>
          {myResponse.message && <div className="muted" style={{ marginTop: 6 }}>{myResponse.message}</div>}
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Donor responses ({req.responses.length})</h3>
        {req.responses.length === 0 ? <Empty>No responses yet{req.isemergency ? ' — emergency alerts go to compatible donors' : ''}</Empty> : req.responses.map((r) => (
          <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <div className="row" style={{ gap: 10 }}>
              <Avatar name={r.donorname} src={r.donoravatar} size="sm" />
              <div>
                <strong>{r.donorname ?? `Donor #${r.donorid}`}</strong> <Badge tone="danger">{r.bloodgroup}</Badge>
                <div className="muted" style={{ fontSize: 12 }}>{r.donordistrict ?? ''}{r.message ? ` · "${r.message}"` : ''}</div>
              </div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <Badge tone={r.response === 'ACCEPTED' || r.response === 'ASSIGNED' ? 'ok' : r.response === 'DECLINED' ? 'danger' : 'warn'}>{r.response}</Badge>
              {r.respondedat && <span className="muted" style={{ fontSize: 11 }}>{timeAgo(r.respondedat)}</span>}
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!responding} onClose={() => setResponding(null)} title={responding === 'ACCEPTED' ? 'Accept this request?' : 'Decline this request?'} small>
        <p className="muted">{responding === 'ACCEPTED' ? 'The requester will be notified. Acceptance does not guarantee a donation will take place — final eligibility is confirmed by medical staff.' : 'The requester will be notified that you declined.'}</p>
        <div className="row">
          <button className="btn primary" onClick={() => respond(responding!)}>Confirm</button>
          <button className="btn" onClick={() => setResponding(null)}>Back</button>
        </div>
      </Modal>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign donor" small>
        <Field label="Donor ID"><input className="input" value={assignId} onChange={(e) => setAssignId(e.target.value)} placeholder="Donor profile ID" /></Field>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={!assignId} onClick={async () => { await act('assign', { donorId: Number(assignId) }); setAssignOpen(false); setAssignId(''); }}>Assign</button>
          <button className="btn" onClick={() => setAssignOpen(false)}>Cancel</button>
        </div>
      </Modal>

      <Modal open={donationOpen} onClose={() => setDonationOpen(false)} title="Record donation" wide>
        <div className="grid-2">
          <Field label="Donor ID *"><input className="input" value={String(donation.donorId ?? '')} onChange={(e) => setDonation({ ...donation, donorId: e.target.value })} /></Field>
          <Field label="Donation date"><input className="input" type="date" value={String(donation.donatedAt ?? '')} onChange={(e) => setDonation({ ...donation, donatedAt: e.target.value })} /></Field>
          <Field label="Hospital"><input className="input" value={String(donation.hospitalName ?? '')} onChange={(e) => setDonation({ ...donation, hospitalName: e.target.value })} /></Field>
          <Field label="Donation center"><input className="input" value={String(donation.donationCenter ?? '')} onChange={(e) => setDonation({ ...donation, donationCenter: e.target.value })} /></Field>
        </div>
        <Field label="Notes"><input className="input" value={String(donation.notes ?? '')} onChange={(e) => setDonation({ ...donation, notes: e.target.value })} /></Field>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={recordDonation}>Record (pending verification)</button>
          <button className="btn" onClick={() => setDonationOpen(false)}>Cancel</button>
        </div>
      </Modal>

      <div style={{ marginTop: 12 }}>
        <Link href="/blood/requests" className="btn sm">← All requests</Link>
      </div>
    </div>
  );
}
