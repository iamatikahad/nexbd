'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface Ride {
  id: number; ride_number: string; status: string; pickup_address: string; drop_address: string;
  distance_km?: number; estimated_fare_bdt?: number; driver_name?: string | null; driver_phone?: string | null;
  rider_name?: string; requested_at?: string; created_at?: string;
  driver_id?: number | null; rating?: number | null; my_rating?: number;
}
interface Estimate { distanceKm: number; estimatedMinutes: number; estimatedFareBdt: number }
interface DriverProfile { id: number; status: string; is_online?: number; vehicle_type?: string; vehicle_model?: string; vehicle_number?: string }
interface DriverRequest {
  id: number; ride_number: string; pickup_address: string; drop_address: string;
  distance_km?: number; estimated_fare_bdt?: number; rider_name?: string; rider_phone?: string; requested_at?: string;
}
interface NearbyDriver { id: number; user_id: number; vehicle_type: string; distance_km: number }
interface DriverHistoryRide {
  id: number; ride_number: string; status: string; pickup_address: string; drop_address: string;
  distance_km?: number; estimated_fare_bdt?: number; rider_name?: string; rider_phone?: string;
  completed_at?: string; created_at?: string; my_rating?: number;
}

// Quick-pick Dhaka landmarks for low-bandwidth-friendly coordinate entry
const LANDMARKS = [
  { label: 'Gulshan 1', lat: 23.7808, lng: 90.4198 },
  { label: 'Dhanmondi', lat: 23.7461, lng: 90.3742 },
  { label: 'Motijheel', lat: 23.7339, lng: 90.4115 },
  { label: 'Uttara', lat: 23.8759, lng: 90.3795 },
  { label: 'Mirpur', lat: 23.8223, lng: 90.3654 },
  { label: 'Chattogram', lat: 22.3569, lng: 91.7832 },
];

type Tab = 'book' | 'myrides' | 'driver';

export default function RidesPage() {
  const [tab, setTab] = useState<Tab>('book');
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | string | null>(null);

  const [pickup, setPickup] = useState({ address: '', lat: '', lng: '' });
  const [drop, setDrop] = useState({ address: '', lat: '', lng: '' });
  const [estimate, setEstimate] = useState<Estimate | null>(null);

  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [driverRequests, setDriverRequests] = useState<DriverRequest[]>([]);
  const [nearby, setNearby] = useState<NearbyDriver[]>([]);
  const [driverOnline, setDriverOnline] = useState(false);
  const [driverForm, setDriverForm] = useState({ vehicleType: 'MOTORBIKE', vehicleModel: '', vehicleNumber: '', licenseNumber: '' });
  const [showDriverForm, setShowDriverForm] = useState(false);
  const [driverHistory, setDriverHistory] = useState<DriverHistoryRide[]>([]);
  const [ratingForm, setRatingForm] = useState<Record<number, { score: number; comment: string }>>({});

  async function rateRide(rideId: number) {
    const f = ratingForm[rideId] ?? { score: 5, comment: '' };
    setBusy(`rate-${rideId}`);
    try {
      await apiFetch(`/rides/${rideId}/rate`, { method: 'POST', body: JSON.stringify({ score: f.score, comment: f.comment || undefined }) });
      await Promise.all([loadRides(), loadDriver()]);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  function ratingStars(rideId: number, current?: number | null) {
    return (
      <select className="input" style={{ width: 'auto' }} value={ratingForm[rideId]?.score ?? current ?? 5}
        onChange={(e) => setRatingForm((f) => ({ ...f, [rideId]: { score: Number(e.target.value), comment: f[rideId]?.comment ?? '' } }))}>
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
      </select>
    );
  }

  const loadRides = useCallback(async () => {
    try { setRides(await apiFetch<Ride[]>('/rides')); } catch (e) { setError(e); }
  }, []);

  const loadDriver = useCallback(async () => {
    try {
      const d = await apiFetch<DriverProfile | null>('/driver/me');
      setDriver(d);
      if (d && d.status === 'ACTIVE') {
        const [reqs, hist, near] = await Promise.all([
          apiFetch<DriverRequest[]>('/driver/requests'),
          apiFetch<DriverHistoryRide[]>('/driver/history').catch(() => [] as DriverHistoryRide[]),
          apiFetch<NearbyDriver[]>('/driver/nearby?lat=23.7808&lng=90.4198').catch(() => [] as NearbyDriver[]),
        ]);
        setDriverRequests(reqs);
        setDriverHistory(hist);
        setNearby(near);
        setDriverOnline(!!d.is_online);
      }
    } catch (e) { setError(e); }
  }, []);

  useEffect(() => {
    (async () => {
      try { await loadRides(); await loadDriver(); }
      finally { setLoading(false); }
    })();
  }, [loadRides, loadDriver]);

  function switchTab(t: Tab) {
    setTab(t);
    if (t === 'myrides') loadRides();
    if (t === 'driver') loadDriver();
  }

  function pickLandmark(which: 'pickup' | 'drop', lm: typeof LANDMARKS[number]) {
    const v = { address: lm.label, lat: String(lm.lat), lng: String(lm.lng) };
    if (which === 'pickup') setPickup(v); else setDrop(v);
    setEstimate(null);
  }

  function useMyLocation(which: 'pickup' | 'drop') {
    if (!navigator.geolocation) { setError(new Error('Geolocation is not supported by this browser.')); return; }
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const v = { address: 'Current location', lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) };
        if (which === 'pickup') setPickup(v); else setDrop(v);
        setEstimate(null);
      },
      () => setError(new Error('Could not get your location. Check browser permission.')),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  const coordsValid = [pickup.lat, pickup.lng, drop.lat, drop.lng].every((v) => v !== '' && !Number.isNaN(parseFloat(v)));

  // Auto-estimate whenever both endpoints have valid coordinates
  useEffect(() => {
    if (!coordsValid) return;
    const t = setTimeout(() => {
      getEstimate().catch(() => {});
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup.lat, pickup.lng, drop.lat, drop.lng]);

  async function getEstimate() {
    const pl = parseFloat(pickup.lat), pn = parseFloat(pickup.lng), dl = parseFloat(drop.lat), dn = parseFloat(drop.lng);
    if ([pl, pn, dl, dn].some(Number.isNaN)) { setError(new Error('Enter valid coordinates for both points.')); return; }
    setError(null);
    try { setEstimate(await apiFetch<Estimate>(`/rides/estimate?pickupLat=${pl}&pickupLng=${pn}&dropLat=${dl}&dropLng=${dn}`)); }
    catch (e) { setError(e); }
  }

  async function requestRide() {
    if (!pickup.address || !drop.address) { setError(new Error('Enter pickup and drop addresses.')); return; }
    const pl = parseFloat(pickup.lat), pn = parseFloat(pickup.lng), dl = parseFloat(drop.lat), dn = parseFloat(drop.lng);
    if ([pl, pn, dl, dn].some(Number.isNaN)) { setError(new Error('Enter valid coordinates.')); return; }
    setBusy('request');
    try {
      await apiFetch('/rides', {
        method: 'POST',
        body: JSON.stringify({
          pickupAddress: pickup.address, dropAddress: drop.address,
          pickupLat: pl, pickupLng: pn, dropLat: dl, dropLng: dn,
        }),
      });
      setPickup({ address: '', lat: '', lng: '' }); setDrop({ address: '', lat: '', lng: '' }); setEstimate(null);
      await loadRides(); setTab('myrides');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function cancelRide(id: number) {
    const reason = prompt('Cancellation reason (optional):') ?? '';
    try { await apiFetch(`/rides/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: reason || undefined }) }); await loadRides(); }
    catch (e) { setError(e); }
  }

  async function rideStatus(id: number, status: string) {
    try { await apiFetch(`/rides/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }); await loadRides(); }
    catch (e) { setError(e); }
  }

  async function registerDriver() {
    setBusy('driver');
    try { await apiFetch('/driver/register', { method: 'POST', body: JSON.stringify(driverForm) }); setShowDriverForm(false); await loadDriver(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function goOnline(online: boolean) {
    try {
      await apiFetch('/driver/online', { method: 'POST', body: JSON.stringify({ online, lat: 23.7808, lng: 90.4198 }) });
      setDriverOnline(online); await loadDriver();
    } catch (e) { setError(e); }
  }

  async function refreshNearby() {
    try { setNearby(await apiFetch<NearbyDriver[]>('/driver/nearby?lat=23.7808&lng=90.4198')); }
    catch (e) { setError(e); }
  }

  async function acceptRide(id: number) {
    setBusy(id);
    try { await apiFetch(`/driver/rides/${id}/accept`, { method: 'POST' }); await loadDriver(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  const canTransition = (r: Ride, to: string) => {
    const flow: Record<string, string[]> = { ACCEPTED: ['STARTED'], STARTED: ['COMPLETED'] };
    return (flow[r.status] ?? []).includes(to);
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Rides"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'book', label: 'Book a ride' },
        { id: 'myrides', label: `My rides (${rides.length})` },
        { id: 'driver', label: 'Driver' },
      ]} active={tab} onChange={switchTab} />

      {tab === 'book' && (
        <div className="grid cols-2">
          <div className="card">
            <div className="section-title">Pickup</div>
            <div className="form-grid">
              <Field label="Address"><input className="input" value={pickup.address} onChange={(e) => setPickup({ ...pickup, address: e.target.value })} placeholder="e.g. House 12, Road 5, Gulshan" /></Field>
              <div className="form-row">
                <Field label="Latitude"><input className="input" type="number" step="any" value={pickup.lat} onChange={(e) => setPickup({ ...pickup, lat: e.target.value })} /></Field>
                <Field label="Longitude"><input className="input" type="number" step="any" value={pickup.lng} onChange={(e) => setPickup({ ...pickup, lng: e.target.value })} /></Field>
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Quick pickup:</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {LANDMARKS.map((lm) => (
                  <button key={lm.label} type="button"
                    className={`btn sm ${pickup.address === lm.label ? '' : 'ghost'}`}
                    onClick={() => pickLandmark('pickup', lm)}>P: {lm.label}</button>
                ))}
                <button type="button" className="btn sm ghost" onClick={() => useMyLocation('pickup')}>My location</button>
              </div>
            </div>
            <div className="section-title" style={{ marginTop: 16 }}>Drop-off</div>
            <div className="form-grid">
              <Field label="Address"><input className="input" value={drop.address} onChange={(e) => setDrop({ ...drop, address: e.target.value })} placeholder="e.g. Dhanmondi Circle" /></Field>
              <div className="form-row">
                <Field label="Latitude"><input className="input" type="number" step="any" value={drop.lat} onChange={(e) => setDrop({ ...drop, lat: e.target.value })} /></Field>
                <Field label="Longitude"><input className="input" type="number" step="any" value={drop.lng} onChange={(e) => setDrop({ ...drop, lng: e.target.value })} /></Field>
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Quick drop-off:</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {LANDMARKS.map((lm) => (
                  <button key={lm.label} type="button"
                    className={`btn sm ${drop.address === lm.label ? '' : 'ghost'}`}
                    onClick={() => pickLandmark('drop', lm)}>D: {lm.label}</button>
                ))}
                <button type="button" className="btn sm ghost" onClick={() => useMyLocation('drop')}>My location</button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn secondary" onClick={getEstimate} disabled={!coordsValid}>Estimate fare</button>
              <button className="btn" onClick={requestRide} disabled={busy === 'request' || !coordsValid}>{busy === 'request' ? 'Requesting…' : 'Request ride'}</button>
            </div>
          </div>
          <div className="card">
            <div className="section-title">Fare estimate</div>
            {!estimate && <Empty>Enter coordinates and tap “Estimate fare”. Distance uses straight-line (haversine); actual fare may vary with route.</Empty>}
            {estimate && (
              <div>
                <div className="list-item"><span>Distance</span><strong>{estimate.distanceKm} km</strong></div>
                <div className="list-item"><span>Est. time</span><strong>{estimate.estimatedMinutes} min</strong></div>
                <div className="list-item"><span>Est. fare</span><strong style={{ fontSize: 20, color: 'var(--brand-dark)' }}>{fmtBdt(estimate.estimatedFareBdt)}</strong></div>
                <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Base ৳50 + ৳18/km + ৳2/min. Cash or bKash after ride completion.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'myrides' && (
        <div className="card">
          {rides.length === 0 && <Empty>No rides yet — book your first ride.</Empty>}
          {rides.map((r) => (
            <div className="card" key={r.id} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{r.ride_number}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{r.pickup_address} → {r.drop_address}</div>
                  {r.driver_name && <div className="muted" style={{ fontSize: 13 }}>Driver: {r.driver_name} {r.driver_phone ? `· ${r.driver_phone}` : ''}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{fmtBdt(r.estimated_fare_bdt)}</strong><br />
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </div>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{r.distance_km} km · {timeAgo(r.requested_at ?? r.created_at)}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {r.status === 'REQUESTED' && <button className="btn sm danger" onClick={() => cancelRide(r.id)}>Cancel</button>}
                {r.status === 'ACCEPTED' && <button className="btn sm" onClick={() => rideStatus(r.id, 'STARTED')}>Start trip</button>}
                {canTransition(r, 'COMPLETED') === false && r.status === 'STARTED' && <button className="btn sm" onClick={() => rideStatus(r.id, 'COMPLETED')}>Complete</button>}
                {['REQUESTED', 'ACCEPTED'].includes(r.status) && <button className="btn sm ghost" onClick={() => cancelRide(r.id)}>Cancel</button>}
              </div>
              {r.status === 'COMPLETED' && r.driver_id != null && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  {r.my_rating ? (
                    <div className="muted" style={{ fontSize: 12 }}>You rated this ride: {'★'.repeat(r.my_rating)}</div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="muted" style={{ fontSize: 12 }}>Rate driver {r.driver_name ?? ''}:</span>
                      {ratingStars(r.id)}
                      <input className="input" style={{ flex: 1, minWidth: 120 }} placeholder="Comment (optional)"
                        value={ratingForm[r.id]?.comment ?? ''}
                        onChange={(e) => setRatingForm((f) => ({ ...f, [r.id]: { score: f[r.id]?.score ?? 5, comment: e.target.value } }))} />
                      <button className="btn sm secondary" disabled={busy === `rate-${r.id}`} onClick={() => rateRide(r.id)}>Submit</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'driver' && (
        <div>
          {!driver ? (
            <div className="card" style={{ maxWidth: 560 }}>
              <div className="section-title">Become a driver</div>
              <p className="muted">Driver accounts are reviewed by admins before you can go online.</p>
              {showDriverForm ? (
                <div className="form-grid">
                  <div className="form-row">
                    <Field label="Vehicle type">
                      <select className="input" value={driverForm.vehicleType} onChange={(e) => setDriverForm({ ...driverForm, vehicleType: e.target.value })}>
                        <option value="MOTORBIKE">Motorbike</option>
                        <option value="CNG">CNG</option>
                        <option value="CAR">Car</option>
                      </select>
                    </Field>
                    <Field label="Vehicle model"><input className="input" value={driverForm.vehicleModel} onChange={(e) => setDriverForm({ ...driverForm, vehicleModel: e.target.value })} /></Field>
                  </div>
                  <div className="form-row">
                    <Field label="Vehicle number *"><input className="input" value={driverForm.vehicleNumber} onChange={(e) => setDriverForm({ ...driverForm, vehicleNumber: e.target.value })} /></Field>
                    <Field label="License number"><input className="input" value={driverForm.licenseNumber} onChange={(e) => setDriverForm({ ...driverForm, licenseNumber: e.target.value })} /></Field>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" disabled={busy === 'driver' || !driverForm.vehicleNumber.trim()} onClick={registerDriver}>Submit for review</button>
                    <button className="btn ghost" onClick={() => setShowDriverForm(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button className="btn" onClick={() => setShowDriverForm(true)}>Register as driver</button>
              )}
            </div>
          ) : (
            <>
              <div className="stat-grid">
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Driver account</div><div style={{ fontWeight: 700 }}>{driver.vehicle_type} {driver.vehicle_number}</div><Badge tone={statusTone(driver.status)}>{driver.status}</Badge></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Status</div><div style={{ fontSize: 24, fontWeight: 700 }}>{driverOnline ? 'Online' : 'Offline'}</div></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Ride requests</div><div style={{ fontSize: 24, fontWeight: 700 }}>{driverRequests.length}</div></div>
              </div>
              {driver.status !== 'ACTIVE' && <div className="card" style={{ marginBottom: 14 }}><Badge tone="warn">Pending admin approval</Badge> <span className="muted">You can register now; going online unlocks after approval.</span></div>}
              {driver.status === 'ACTIVE' && (
                <div className="card" style={{ marginBottom: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button className={`btn ${driverOnline ? 'danger' : ''}`} onClick={() => goOnline(!driverOnline)}>
                    {driverOnline ? 'Go offline' : 'Go online'}
                  </button>
                  <button className="btn ghost" onClick={refreshNearby}>Refresh nearby drivers</button>
                </div>
              )}
              <div className="grid cols-2">
                <div className="card">
                  <div className="section-title">Ride requests</div>
                  {driverRequests.length === 0 && <Empty>{driverOnline ? 'No pending requests.' : 'Go online to receive requests.'}</Empty>}
                  {driverRequests.map((r) => (
                    <div className="card" key={r.id} style={{ marginBottom: 10, padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <div><strong>{r.ride_number}</strong><div className="muted" style={{ fontSize: 12 }}>{r.rider_name} {r.rider_phone ? `· ${r.rider_phone}` : ''}</div></div>
                        <strong>{fmtBdt(r.estimated_fare_bdt)}</strong>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6 }}>{r.pickup_address} → {r.drop_address} · {r.distance_km} km</div>
                      <button className="btn sm" style={{ marginTop: 8 }} disabled={busy === r.id} onClick={() => acceptRide(r.id)}>Accept ride</button>
                    </div>
                  ))}
                </div>
                <div className="card">
                  <div className="section-title">Completed rides</div>
                  {driverHistory.length === 0 && <Empty>No completed rides yet.</Empty>}
                  {driverHistory.filter((h) => h.status === 'COMPLETED').map((h) => (
                    <div className="card" key={h.id} style={{ marginBottom: 10, padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <div><strong>{h.ride_number}</strong><div className="muted" style={{ fontSize: 12 }}>{h.rider_name} {h.rider_phone ? `· ${h.rider_phone}` : ''}</div></div>
                        <strong>{fmtBdt(h.estimated_fare_bdt)}</strong>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6 }}>{h.pickup_address} → {h.drop_address} · {h.distance_km} km</div>
                      {Number(h.my_rating) > 0 ? (
                        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>You rated this rider: {'★'.repeat(Number(h.my_rating))}</div>
                      ) : (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                          {ratingStars(h.id)}
                          <input className="input" style={{ flex: 1, minWidth: 100 }} placeholder="Comment (optional)"
                            value={ratingForm[h.id]?.comment ?? ''}
                            onChange={(e) => setRatingForm((f) => ({ ...f, [h.id]: { score: f[h.id]?.score ?? 5, comment: e.target.value } }))} />
                          <button className="btn sm secondary" disabled={busy === `rate-${h.id}`} onClick={() => rateRide(h.id)}>Rate rider</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="card">
                  <div className="section-title">Nearby drivers</div>
                  {nearby.length === 0 && <Empty>No online drivers nearby (Dhampur/Gulshan area).</Empty>}
                  {nearby.map((d) => (
                    <div className="list-item" key={d.id}>
                      <div className="who"><div className="name">Driver #{d.user_id}</div><div className="sub">{d.vehicle_type}</div></div>
                      <Badge>{d.distance_km} km</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
