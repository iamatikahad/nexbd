'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, fmtBdt, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Hotel { id: number; name: string; address: string; districtname: string; starrating: number; pricepernightbdt: number; amenities: string; phone: string }
interface Booking { id: number; booking_type: string; provider_name: string; status: string; amount_bdt: number; departure_at: string; details: string; created_at: string }

const TYPES = ['HOTEL', 'BUS', 'TRAIN', 'FLIGHT', 'TOUR', 'PARCEL'];

export default function TravelPage() {
  const [tab, setTab] = useState('Hotels');
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const [req, setReq] = useState(false);
  const [bType, setBType] = useState('HOTEL'); const [bProv, setBProv] = useState(''); const [bDate, setBDate] = useState(''); const [bAmt, setBAmt] = useState(''); const [bDet, setBDet] = useState('');

  function load() {
    setLoading(true); setError(null);
    Promise.all([
      apiFetch<Hotel[]>(`/travel/hotels?limit=50${search ? `&search=${encodeURIComponent(search)}` : ''}`).then(setHotels),
      apiFetch<Booking[]>('/travel/bookings').then(setBookings).catch(() => setBookings([])),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, [search]); // eslint-disable-line

  async function submitReq() {
    try {
      await apiFetch('/travel/bookings', { method: 'POST', body: JSON.stringify({ bookingType: bType, providerName: bProv || undefined, departureAt: bDate ? new Date(bDate).toISOString() : undefined, amountBdt: bAmt ? +bAmt : undefined, details: bDet || undefined }) });
      toast('Booking request recorded — awaiting provider confirmation'); setReq(false); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function cancel(id: number) {
    try { await apiFetch(`/travel/bookings/${id}/cancel`, { method: 'POST' }); toast('Cancelled'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Cancel failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Travel" sub="Hotels & booking requests — live ticketing pending provider integrations">
        <button className="btn primary sm" onClick={() => setReq(true)}>+ Booking request</button>
      </PageHeader>
      <Tabs tabs={[{id:'Hotels',label:'Hotels'},{id:'My Bookings',label:'My Bookings'}]} active={tab} onChange={setTab} />
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : tab === 'Hotels' ? (
        <>
          <input className="input" placeholder="Search hotels…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ margin: '12px 0', maxWidth: 320 }} />
          <div className="grid-2">
            {hotels.map((h) => (
              <div key={h.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{h.name}</strong><Badge tone="ok">{h.starrating}★</Badge>
                </div>
                <div className="muted" style={{ fontSize: 13 }}>{h.districtname}{h.amenities ? ` · ${h.amenities}` : ''}</div>
                <div style={{ marginTop: 6 }}><strong>{fmtBdt(h.pricepernightbdt)}</strong><span className="muted" style={{ fontSize: 12 }}>/night</span></div>
                <button className="btn primary sm" style={{ marginTop: 8 }} onClick={() => { setBType('HOTEL'); setBProv(h.name); setReq(true); }}>Request</button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="card" style={{ marginTop: 12 }}>
          {bookings.length === 0 ? <Empty>No bookings yet</Empty> : bookings.map((b) => (
            <div key={b.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div><strong>{b.booking_type}</strong>{b.provider_name ? <span> · {b.provider_name}</span> : null}<div className="muted" style={{ fontSize: 12 }}>{b.departure_at ? new Date(b.departure_at).toLocaleString() : 'date TBD'}{b.details ? ` · ${b.details}` : ''}</div></div>
                <div style={{ textAlign: 'right' }}>
                  <Badge tone={b.status === 'CONFIRMED' ? 'ok' : b.status === 'CANCELLED' ? 'danger' : 'warn'}>{b.status}</Badge>
                  {b.amount_bdt ? <div className="muted" style={{ fontSize: 12 }}>{fmtBdt(b.amount_bdt)}</div> : null}
                </div>
              </div>
              {['REQUESTED', 'PENDING'].includes(b.status) && <button className="btn sm" style={{ marginTop: 6 }} onClick={() => cancel(b.id)}>Cancel</button>}
            </div>
          ))}
        </div>
      )}
      <Modal open={req} onClose={() => setReq(false)} title="Booking request">
        <Field label="Type">
          <select className="input" value={bType} onChange={(e) => setBType(e.target.value)}>
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Provider / hotel name"><input className="input" value={bProv} onChange={(e) => setBProv(e.target.value)} /></Field>
        <Field label="Date"><input className="input" type="date" value={bDate} onChange={(e) => setBDate(e.target.value)} /></Field>
        <Field label="Amount (৳, optional)"><input className="input" type="number" value={bAmt} onChange={(e) => setBAmt(e.target.value)} /></Field>
        <Field label="Details"><textarea className="input" rows={2} value={bDet} onChange={(e) => setBDet(e.target.value)} placeholder="Route, passengers, room type…" /></Field>
        <button className="btn primary" onClick={submitReq}>Submit request</button>
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>This records a request only — no booking is confirmed until a provider integration confirms it.</p>
      </Modal>
    </div>
  );
}
