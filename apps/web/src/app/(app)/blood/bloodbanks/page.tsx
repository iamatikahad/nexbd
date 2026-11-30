'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, statusTone, toast } from '@/components/ui';

interface Bank {
  id: number; name: string; status: string; districtname?: string; hospitalname?: string;
  orgname?: string; availableunits: number; phone?: string; address?: string;
}
interface Unit {
  id: number; unitcode: string; bloodgroup: string; component: string;
  expiryat?: string; screeningstatus: string; status: string; daystoexpiry?: number;
}
interface BankDetail extends Bank { myRole?: string | null; staff: { id: number; userid: number; role: string; status: string; displayname?: string }[] }

export default function BloodBanksPage() {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [detail, setDetail] = useState<BankDetail | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [unitForm, setUnitForm] = useState<Record<string, unknown>>({});

  function load() {
    setLoading(true); setError(null);
    apiFetch<Bank[]>('/blood/bloodbanks').then(setBanks).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []);

  async function openBank(id: number) {
    try {
      const d = await apiFetch<BankDetail>(`/blood/bloodbanks/${id}`);
      setDetail(d);
      setUnits(await apiFetch<Unit[]>(`/blood/bloodbanks/${id}/units`).catch(() => []));
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function createBank() {
    try {
      await apiFetch('/blood/bloodbanks', { method: 'POST', body: JSON.stringify({
        name: form.name, hospitalId: form.hospitalId ? Number(form.hospitalId) : undefined,
        address: form.address || undefined, phone: form.phone || undefined,
      })});
      toast('Blood bank submitted for verification'); setCreateOpen(false); setForm({}); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function receive() {
    try {
      await apiFetch(`/blood/bloodbanks/${detail!.id}/units`, { method: 'POST', body: JSON.stringify({
        unitCode: unitForm.unitCode, bloodGroup: unitForm.bloodGroup,
        component: unitForm.component || 'WHOLE_BLOOD',
        expiryAt: unitForm.expiryAt || undefined, storageLocation: unitForm.storageLocation || undefined,
      })});
      toast('Unit received — pending screening'); setReceiveOpen(false); setUnitForm({}); openBank(detail!.id);
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function unitAction(unitId: number, action: string, body?: unknown) {
    try {
      const path = action === 'screen' ? `/blood/units/${unitId}/screen` : `/blood/units/${unitId}/${action}`;
      await apiFetch(path, { method: 'POST', body: body ? JSON.stringify(body) : '{}' });
      toast('Done'); if (detail) openBank(detail.id);
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function moderate(id: number, action: string) {
    try { await apiFetch(`/blood/bloodbanks/${id}/${action}`, { method: 'POST' }); toast('Done'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Blood Banks" sub="Inventory, units & screening status">
        <button className="btn primary sm" onClick={() => setCreateOpen(true)}>+ Register bank</button>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : banks.length === 0 ? <Empty>No blood banks registered</Empty> : (
        <div className="grid-2">
          {banks.map((b) => (
            <div key={b.id} className="card" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
              onClick={() => openBank(b.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBank(b.id); } }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>{b.name}</strong>
                <Badge tone={statusTone(b.status)}>{b.status}</Badge>
              </div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{[b.hospitalname, b.orgname, b.districtname].filter(Boolean).join(' · ')}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{b.availableunits} units available</div>
            </div>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register blood bank" wide>
        <div className="grid-2">
          <Field label="Bank name *"><input className="input" value={String(form.name ?? '')} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Hospital ID (optional)"><input className="input" value={String(form.hospitalId ?? '')} onChange={(e) => setForm({ ...form, hospitalId: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={String(form.phone ?? '')} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Address"><input className="input" value={String(form.address ?? '')} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={createBank}>Submit for verification</button>
          <button className="btn" onClick={() => setCreateOpen(false)}>Cancel</button>
        </div>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.name} wide>
        {detail && (
          <>
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <Badge tone={statusTone(detail.status)}>{detail.status}</Badge>
              {detail.myRole && <Badge tone="muted">Your role: {detail.myRole}</Badge>}
              <span className="muted">{detail.availableunits} units available</span>
            </div>
            {detail.status === 'PENDING' && (
              <div className="row" style={{ gap: 6, marginBottom: 10 }}>
                <span className="muted" style={{ fontSize: 12 }}>Admin actions:</span>
                <button className="btn sm" onClick={() => moderate(detail.id, 'verify')}>Verify</button>
                <button className="btn sm" onClick={() => moderate(detail.id, 'reject')}>Reject</button>
                <button className="btn sm" onClick={() => moderate(detail.id, 'suspend')}>Suspend</button>
              </div>
            )}
            {(detail.myRole || detail.status === 'VERIFIED') && (
              <button className="btn primary sm" style={{ marginBottom: 12 }} onClick={() => setReceiveOpen(true)}>+ Receive unit</button>
            )}
            <h4>Units ({units.length})</h4>
            {units.length === 0 ? <Empty>No units</Empty> : units.map((u) => (
              <div key={u.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
                <div>
                  <strong>{u.unitcode}</strong> <Badge tone="danger">{u.bloodgroup}</Badge> <Badge tone="muted">{u.component.replace(/_/g, ' ')}</Badge>
                  <div className="muted" style={{ fontSize: 12 }}>
                    expires {u.expiryat ? new Date(u.expiryat).toLocaleDateString() : '—'}
                    {u.daystoexpiry != null && u.daystoexpiry <= 7 ? ` (${u.daystoexpiry}d)` : ''}
                  </div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <Badge tone={u.screeningstatus === 'PASSED' ? 'ok' : u.screeningstatus === 'FAILED' ? 'danger' : 'warn'}>screen: {u.screeningstatus}</Badge>
                  <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                  {detail.myRole === 'ADMIN' && u.screeningstatus === 'PENDING' && (
                    <>
                      <button className="btn sm" onClick={() => unitAction(u.id, 'screen', { screeningStatus: 'PASSED' })}>Pass</button>
                      <button className="btn sm" onClick={() => unitAction(u.id, 'screen', { screeningStatus: 'FAILED' })}>Fail</button>
                    </>
                  )}
                  {detail.myRole === 'ADMIN' && u.status === 'AVAILABLE' && (
                    <>
                      <button className="btn sm" onClick={() => unitAction(u.id, 'reserve')}>Reserve</button>
                      <button className="btn sm" onClick={() => unitAction(u.id, 'issue')}>Issue</button>
                    </>
                  )}
                  {detail.myRole === 'ADMIN' && u.status === 'RESERVED' && (
                    <button className="btn sm" onClick={() => unitAction(u.id, 'release')}>Release</button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </Modal>

      <Modal open={receiveOpen} onClose={() => setReceiveOpen(false)} title="Receive blood unit" wide>
        <div className="grid-2">
          <Field label="Unit code *"><input className="input" value={String(unitForm.unitCode ?? '')} onChange={(e) => setUnitForm({ ...unitForm, unitCode: e.target.value })} placeholder="e.g. U-2025-001" /></Field>
          <Field label="Blood group *">
            <select className="input" value={String(unitForm.bloodGroup ?? 'O+')} onChange={(e) => setUnitForm({ ...unitForm, bloodGroup: e.target.value })}>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Component">
            <select className="input" value={String(unitForm.component ?? 'WHOLE_BLOOD')} onChange={(e) => setUnitForm({ ...unitForm, component: e.target.value })}>
              {['WHOLE_BLOOD', 'PRBC', 'PLASMA', 'PLATELETS', 'CRYO', 'OTHER'].map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
          </Field>
          <Field label="Expiry date"><input className="input" type="date" value={String(unitForm.expiryAt ?? '')} onChange={(e) => setUnitForm({ ...unitForm, expiryAt: e.target.value })} /></Field>
          <Field label="Storage location"><input className="input" value={String(unitForm.storageLocation ?? '')} onChange={(e) => setUnitForm({ ...unitForm, storageLocation: e.target.value })} /></Field>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={receive}>Receive</button>
          <button className="btn" onClick={() => setReceiveOpen(false)}>Cancel</button>
        </div>
      </Modal>
    </div>
  );
}
