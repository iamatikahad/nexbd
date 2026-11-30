'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Stat, statusTone, toast } from '@/components/ui';

interface MyHospital { hospitalid: number; role: string; name: string; districtname?: string }
interface HospitalReq {
  id: number; patientname: string; bloodgroup: string; status: string; isemergency: number;
  unitsneeded: number; requireddate?: string; requestername?: string; createdat: string;
}
interface Dash { stats: Record<string, number>; recent: { id: number; patientname: string; bloodgroup: string; status: string; isemergency: number; createdat: string }[] }

export default function HospitalsPage() {
  const [hospitals, setHospitals] = useState<MyHospital[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [dash, setDash] = useState<Dash | null>(null);
  const [requests, setRequests] = useState<HospitalReq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [staffId, setStaffId] = useState('');

  useEffect(() => {
    apiFetch<MyHospital[]>('/blood/hospitals/mine')
      .then((h) => { setHospitals(h); if (h[0]) setSelected(h[0].hospitalid); })
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) return;
    apiFetch<Dash>(`/blood/hospitals/${selected}/dashboard`).then(setDash).catch(() => {});
    apiFetch<{ items: HospitalReq[] }>(`/blood/hospitals/${selected}/requests?limit=30`).then((r) => setRequests(r.items)).catch(() => setRequests([]));
  }, [selected]);

  async function addStaff() {
    try {
      await apiFetch(`/blood/hospitals/${selected}/staff`, { method: 'POST', body: JSON.stringify({ userId: Number(staffId), role: 'STAFF' }) });
      toast('Staff added'); setAddOpen(false); setStaffId('');
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (loading) return <div><PageHeader title="Hospital Portal" /><Spinner /></div>;

  return (
    <div>
      <PageHeader title="Hospital Portal" sub="Manage blood requests for your hospital">
        {selected && <button className="btn sm" onClick={() => setAddOpen(true)}>+ Add staff</button>}
      </PageHeader>
      {error ? <ErrorBox error={error} /> : null}

      {hospitals.length === 0 ? (
        <div className="card"><Empty>You are not staff at any hospital. Hospital admins can add you by user ID.</Empty></div>
      ) : (
        <>
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            {hospitals.map((h) => (
              <button key={h.hospitalid} className={`btn sm ${selected === h.hospitalid ? 'primary' : ''}`} onClick={() => setSelected(h.hospitalid)}>
                {h.name} <span className="muted">({h.role})</span>
              </button>
            ))}
          </div>

          {dash && (
            <div className="grid-4" style={{ marginBottom: 16 }}>
              <Stat label="Total requests" value={dash.stats.totalrequests ?? 0} />
              <Stat label="Active" value={dash.stats.activerequests ?? 0} />
              <Stat label="Emergencies" value={dash.stats.emergencyrequests ?? 0} />
              <Stat label="Completed" value={dash.stats.completedrequests ?? 0} />
              <Stat label="Verified donations" value={dash.stats.verifieddonations ?? 0} />
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Requests</h3>
            {requests.length === 0 ? <Empty>No requests for this hospital</Empty> : requests.map((r) => (
              <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <strong>#{r.id}</strong> {r.patientname} <Badge tone="danger">{r.bloodgroup}</Badge> ×{r.unitsneeded}
                  {r.isemergency ? <Badge tone="warn">EMERGENCY</Badge> : null}
                  <div className="muted" style={{ fontSize: 12 }}>{r.requestername ?? ''} · {r.requireddate ? new Date(r.requireddate).toLocaleDateString() : 'ASAP'}</div>
                </div>
                <Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add hospital staff" small>
        <Field label="User ID"><input className="input" value={staffId} onChange={(e) => setStaffId(e.target.value)} placeholder="NexBD user ID" /></Field>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={addStaff}>Add</button>
          <button className="btn" onClick={() => setAddOpen(false)}>Cancel</button>
        </div>
      </Modal>
    </div>
  );
}
