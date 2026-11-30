'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, statusTone, toast } from '@/components/ui';

interface Ambulance { id: number; name: string; platenumber: string; vehicletype?: string; drivername?: string; driverphone?: string; status: string; tripcount?: number }
interface Trip { id: number; ambulanceid: number; ambulancename?: string; pickupaddress: string; destaddress: string; status: string; assigneddriver?: string; createdat: string; completedat?: string }
const TRIP_NEXT: Record<string, string[]> = {
  REQUESTED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['EN_ROUTE', 'CANCELLED'],
  EN_ROUTE: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['COMPLETED', 'CANCELLED'],
};

export default function AmbulancePage() {
  const [ambs, setAmbs] = useState<Ambulance[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [regOpen, setRegOpen] = useState(false);
  const [tripOpen, setTripOpen] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [tripForm, setTripForm] = useState<Record<string, unknown>>({});

  function load() {
    setLoading(true); setError(null);
    Promise.all([
      apiFetch<Ambulance[]>('/blood/ambulance/mine').then(setAmbs).catch(() => setAmbs([])),
      apiFetch<Trip[]>('/blood/ambulance/trips').then(setTrips).catch(() => setTrips([])),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []);

  async function register() {
    try {
      await apiFetch('/blood/ambulance', { method: 'POST', body: JSON.stringify({
        name: form.name, plateNumber: form.plateNumber, vehicleType: form.vehicleType || undefined,
        driverName: form.driverName || undefined, driverPhone: form.driverPhone || undefined,
      })});
      toast('Ambulance registered'); setRegOpen(false); setForm({}); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function createTrip() {
    try {
      await apiFetch('/blood/ambulance/trips', { method: 'POST', body: JSON.stringify({
        ambulanceId: Number(tripForm.ambulanceId), pickupAddress: tripForm.pickupAddress,
        destAddress: tripForm.destAddress, patientNote: tripForm.patientNote || undefined,
        assignedDriver: tripForm.assignedDriver || undefined,
      })});
      toast('Trip created'); setTripOpen(false); setTripForm({}); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function tripStatus(tripId: number, status: string) {
    try {
      await apiFetch(`/blood/ambulance/trips/${tripId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      toast('Trip updated'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Ambulance Coordination" sub="Register vehicles and manage emergency trips">
        <button className="btn sm" onClick={() => setRegOpen(true)}>+ Register</button>
        <button className="btn primary sm" onClick={() => setTripOpen(true)} disabled={!ambs.length}>+ New trip</button>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>My ambulances</h3>
            {ambs.length === 0 ? <Empty>No ambulances registered</Empty> : ambs.map((a) => (
              <div key={a.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <strong>{a.name}</strong> <Badge tone="muted">{a.platenumber}</Badge>
                  <div className="muted" style={{ fontSize: 12 }}>{[a.vehicletype, a.drivername, a.driverphone].filter(Boolean).join(' · ')}</div>
                </div>
                <Badge tone={statusTone(a.status)}>{a.status}</Badge>
              </div>
            ))}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Trips</h3>
            {trips.length === 0 ? <Empty>No trips</Empty> : trips.map((t) => (
              <div key={t.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>#{t.id}</strong> {t.ambulancename ?? ''}
                    <div className="muted" style={{ fontSize: 12 }}>{t.pickupaddress} → {t.destaddress}</div>
                  </div>
                  <Badge tone={statusTone(t.status)}>{t.status.replace(/_/g, ' ')}</Badge>
                </div>
                <div className="row" style={{ marginTop: 6, gap: 6 }}>
                  {(TRIP_NEXT[t.status] ?? []).map((s) => (
                    <button key={s} className="btn sm" onClick={() => tripStatus(t.id, s)}>{s.replace(/_/g, ' ')}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal open={regOpen} onClose={() => setRegOpen(false)} title="Register ambulance" wide>
        <div className="grid-2">
          <Field label="Vehicle name *"><input className="input" value={String(form.name ?? '')} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Plate number *"><input className="input" value={String(form.plateNumber ?? '')} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} /></Field>
          <Field label="Vehicle type"><input className="input" value={String(form.vehicleType ?? '')} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })} placeholder="e.g. Van, Microbus" /></Field>
          <Field label="Driver name"><input className="input" value={String(form.driverName ?? '')} onChange={(e) => setForm({ ...form, driverName: e.target.value })} /></Field>
          <Field label="Driver phone"><input className="input" value={String(form.driverPhone ?? '')} onChange={(e) => setForm({ ...form, driverPhone: e.target.value })} /></Field>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={register}>Register</button>
          <button className="btn" onClick={() => setRegOpen(false)}>Cancel</button>
        </div>
      </Modal>

      <Modal open={tripOpen} onClose={() => setTripOpen(false)} title="New trip" wide>
        <div className="grid-2">
          <Field label="Ambulance *">
            <select className="input" value={String(tripForm.ambulanceId ?? '')} onChange={(e) => setTripForm({ ...tripForm, ambulanceId: e.target.value })}>
              <option value="">Select</option>
              {ambs.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.platenumber})</option>)}
            </select>
          </Field>
          <Field label="Assigned driver"><input className="input" value={String(tripForm.assignedDriver ?? '')} onChange={(e) => setTripForm({ ...tripForm, assignedDriver: e.target.value })} /></Field>
          <Field label="Pickup address *"><input className="input" value={String(tripForm.pickupAddress ?? '')} onChange={(e) => setTripForm({ ...tripForm, pickupAddress: e.target.value })} /></Field>
          <Field label="Destination *"><input className="input" value={String(tripForm.destAddress ?? '')} onChange={(e) => setTripForm({ ...tripForm, destAddress: e.target.value })} /></Field>
        </div>
        <Field label="Patient note"><input className="input" value={String(tripForm.patientNote ?? '')} onChange={(e) => setTripForm({ ...tripForm, patientNote: e.target.value })} /></Field>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={createTrip}>Create trip</button>
          <button className="btn" onClick={() => setTripOpen(false)}>Cancel</button>
        </div>
      </Modal>
    </div>
  );
}
