'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const AVAILABILITY = [
  { id: 'AVAILABLE', label: 'Available' },
  { id: 'TEMPORARILY_UNAVAILABLE', label: 'Temporarily unavailable' },
  { id: 'RECOVERY_PERIOD', label: 'Recovery period' },
  { id: 'NOT_ACCEPTING_REQUESTS', label: 'Not accepting requests' },
  { id: 'INACTIVE', label: 'Inactive' },
];

interface Donor {
  id: number; bloodgroup: string; availability: string; status: string;
  fullname?: string; phone?: string; email?: string; division?: string;
  districtid?: number; upazilaid?: number; unionname?: string; area?: string;
  emergencycontactname?: string; emergencycontactphone?: string;
  lastdonatedat?: string; verifiedat?: string; verificationnotes?: string;
  displayname?: string; avatarurl?: string; districtname?: string; upazilaname?: string;
  orgid?: number; orgname?: string; notes?: string; verifieddonationcount?: number;
  deactivatedat?: string | null; consentgivenat?: string | null;
  privacy?: Record<string, number> | null;
}
interface District { id: number; nameen: string; division?: string }
interface Upazila { id: number; districtid: number; nameen: string }
interface Donation { id: number; bloodgroup: string; donatedat?: string; hospitalname?: string; donationcenter?: string; status: string; verifiedat?: string; patientname?: string }
interface Org { id: number; name: string; status: string }

const PRIVACY: [string, string, string][] = [
  ['showProfile', 'show_profile', 'Show my profile in donor search'],
  ['showPhone', 'show_phone', 'Show phone number to authorized requesters'],
  ['showEmail', 'show_email', 'Show email to authorized requesters'],
  ['showLocation', 'show_location', 'Show approximate location'],
  ['acceptEmergencyAlerts', 'accept_emergency_alerts', 'Accept emergency blood alerts'],
  ['showHistory', 'show_history', 'Show donation history publicly'],
  ['showOrg', 'show_org', 'Show organization membership'],
];

function toForm(d: Donor): Record<string, unknown> {
  return {
    bloodGroup: d.bloodgroup, availability: d.availability,
    fullName: d.fullname, phone: d.phone, email: d.email, division: d.division,
    districtId: d.districtid, upazilaId: d.upazilaid, unionName: d.unionname, area: d.area,
    emergencyContactName: d.emergencycontactname, emergencyContactPhone: d.emergencycontactphone,
    orgId: d.orgid, lastDonatedAt: d.lastdonatedat, notes: d.notes,
    consentGivenAt: d.consentgivenat,
  };
}

export default function DonorProfilePage() {
  const router = useRouter();
  const [tab, setTab] = useState('Profile');
  const [donor, setDonor] = useState<Donor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [districts, setDistricts] = useState<District[]>([]);
  const [upazilas, setUpazilas] = useState<Upazila[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [history, setHistory] = useState<Donation[]>([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);

  function load() {
    setLoading(true); setError(null);
    apiFetch<Donor | null>('/blood/donors/me')
      .then((d) => { setDonor(d); if (d) setForm(toForm(d)); })
      .catch(setError)
      .finally(() => setLoading(false));
    apiFetch<District[]>('/geo/districts').then(setDistricts).catch(() => {});
    apiFetch<Org[]>('/blood/orgs?status=VERIFIED&limit=100').then((r) => setOrgs(Array.isArray(r) ? r : (r as { items?: Org[] }).items ?? [])).catch(() => {});
    apiFetch<Donation[]>('/blood/donors/me/history').then(setHistory).catch(() => setHistory([]));
  }
  useEffect(load, []);

  useEffect(() => {
    const did = form.districtId as number | undefined;
    if (!did) { setUpazilas([]); return; }
    apiFetch<Upazila[]>(`/geo/upazilas?districtId=${did}`).then(setUpazilas).catch(() => setUpazilas([]));
  }, [form.districtId]);

  function set(k: string, v: unknown) { setForm((f) => ({ ...f, [k]: v })); }

  async function save() {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        bloodGroup: form.bloodGroup,
        fullName: form.fullName || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
        division: form.division || undefined,
        districtId: form.districtId ? Number(form.districtId) : undefined,
        upazilaId: form.upazilaId ? Number(form.upazilaId) : undefined,
        unionName: form.unionName || undefined,
        area: form.area || undefined,
        emergencyContactName: form.emergencyContactName || undefined,
        emergencyContactPhone: form.emergencyContactPhone || undefined,
        orgId: form.orgId ? Number(form.orgId) : undefined,
        lastDonatedAt: form.lastDonatedAt || undefined,
        notes: form.notes || undefined,
        availability: form.availability || undefined,
        consentGiven: !!form.consentGivenAt,
      };
      const saved = await apiFetch<Donor>('/blood/donors/me', { method: 'PUT', body: JSON.stringify(payload) });
      setDonor(saved); setEditing(false); toast('Donor profile saved'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
    finally { setSaving(false); }
  }

  async function setAvailability(a: string) {
    try {
      await apiFetch('/blood/donors/me/availability', { method: 'PATCH', body: JSON.stringify({ availability: a }) });
      toast('Availability updated'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function togglePrivacy(dtoKey: string, current?: number) {
    try {
      await apiFetch('/blood/donors/me/privacy', { method: 'PATCH', body: JSON.stringify({ [dtoKey]: !(current === 1) }) });
      toast('Privacy updated'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function toggleActive() {
    const deactivate = !donor?.deactivatedat;
    if (deactivate && !window.confirm('Deactivate your donor profile? You will stop appearing in searches.')) return;
    try {
      await apiFetch(deactivate ? '/blood/donors/me/deactivate' : '/blood/donors/me/reactivate', { method: 'POST' });
      toast(deactivate ? 'Profile deactivated' : 'Profile reactivated'); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (loading) return <div><PageHeader title="Donor Profile" /><Spinner /></div>;

  return (
    <div>
      <PageHeader title="Donor Profile" sub="Register as a blood donor, manage availability & privacy">
        {donor && <button className="btn sm" onClick={toggleActive}>{donor.deactivatedat ? 'Reactivate' : 'Deactivate'}</button>}
        {donor && !editing && <button className="btn primary sm" onClick={() => { setForm({ ...donor }); setEditing(true); }}>Edit</button>}
      </PageHeader>
      {error ? <ErrorBox error={error} /> : null}

      {!donor && !editing && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h3 style={{ marginTop: 0 }}>Become a blood donor</h3>
          <p className="muted">Register once with your NexBD account. Your profile helps people in Bangladesh find donors during emergencies.</p>
          <button className="btn primary" onClick={() => { setForm({ bloodGroup: 'O+', availability: 'AVAILABLE', consentGivenAt: new Date().toISOString() }); setEditing(true); }}>Register as donor</button>
        </div>
      )}

      {donor && !editing && (
        <>
          <div className="card" style={{ marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <Badge tone="danger">{donor.bloodgroup}</Badge>
            <Badge tone={donor.status === 'VERIFIED' ? 'ok' : 'warn'}>{donor.status}</Badge>
            <span className="muted" style={{ fontSize: 13 }}>
              {donor.availability.replace(/_/g, ' ').toLowerCase()} · {donor.verifieddonationcount ?? 0} verified donations
              {donor.lastdonatedat ? ` · last donated ${new Date(donor.lastdonatedat).toLocaleDateString()}` : ''}
            </span>
            {donor.deactivatedat && <Badge tone="muted">Deactivated</Badge>}
          </div>
          <Tabs tabs={[{ id: 'Profile', label: 'Profile' }, { id: 'Availability', label: 'Availability' }, { id: 'Privacy', label: 'Privacy' }, { id: 'History', label: 'History' }]} active={tab} onChange={setTab} />

          {tab === 'Profile' && (
            <div className="card" style={{ marginTop: 12 }}>
              <div className="grid-2">
                <div><span className="muted">Name</span><div>{donor.fullname || donor.displayname}</div></div>
                <div><span className="muted">Phone</span><div>{donor.phone || '—'}</div></div>
                <div><span className="muted">Email</span><div>{donor.email || '—'}</div></div>
                <div><span className="muted">Location</span><div>{[donor.upazilaname, donor.districtname, donor.division].filter(Boolean).join(', ') || '—'}</div></div>
                <div><span className="muted">Union / Area</span><div>{[donor.unionname, donor.area].filter(Boolean).join(', ') || '—'}</div></div>
                <div><span className="muted">Emergency contact</span><div>{donor.emergencycontactname ? `${donor.emergencycontactname} · ${donor.emergencycontactphone}` : '—'}</div></div>
                <div><span className="muted">Organization</span><div>{donor.orgname || '—'}</div></div>
                <div><span className="muted">Verification</span><div>{donor.verifiedat ? `Verified ${new Date(donor.verifiedat).toLocaleDateString()}` : 'Pending'}{donor.verificationnotes ? ` — ${donor.verificationnotes}` : ''}</div></div>
              </div>
            </div>
          )}

          {tab === 'Availability' && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3 style={{ marginTop: 0 }}>Availability status</h3>
              <p className="muted">Control when donors and hospitals can contact you for blood requests.</p>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                {AVAILABILITY.map((a) => (
                  <button key={a.id} className={`btn sm ${donor.availability === a.id ? 'primary' : ''}`} onClick={() => setAvailability(a.id)}>{a.label}</button>
                ))}
              </div>
            </div>
          )}

          {tab === 'Privacy' && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3 style={{ marginTop: 0 }}>Privacy & consent</h3>
              {PRIVACY.map(([dtoKey, col, label]) => (
                <label key={col} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                  <span>{label}</span>
                  <input type="checkbox" checked={donor.privacy?.[col] !== 0} onChange={() => togglePrivacy(dtoKey, donor.privacy?.[col])} />
                </label>
              ))}
            </div>
          )}

          {tab === 'History' && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3 style={{ marginTop: 0 }}>Donation history</h3>
              {history.length === 0 ? <Empty>No donations recorded yet</Empty> : history.map((h) => (
                <div key={h.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <Badge tone="danger">{h.bloodgroup}</Badge> <strong>{h.donatedat ? new Date(h.donatedat).toLocaleDateString() : '—'}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>{h.hospitalname || h.donationcenter || ''}</div>
                  </div>
                  <Badge tone={h.status === 'VERIFIED' ? 'ok' : h.status === 'REJECTED' ? 'danger' : 'warn'}>{h.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title={donor ? 'Edit donor profile' : 'Register as donor'} wide>
        <div className="grid-2">
          <Field label="Blood group">
            <select className="input" value={String(form.bloodGroup ?? 'O+')} onChange={(e) => set('bloodGroup', e.target.value)}>
              {BLOOD.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Availability">
            <select className="input" value={String(form.availability ?? 'AVAILABLE')} onChange={(e) => set('availability', e.target.value)}>
              {AVAILABILITY.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </Field>
          <Field label="Full name"><input className="input" value={String(form.fullName ?? '')} onChange={(e) => set('fullName', e.target.value)} /></Field>
          <Field label="Phone"><input className="input" value={String(form.phone ?? '')} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Email"><input className="input" type="email" value={String(form.email ?? '')} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Division">
            <input className="input" value={String(form.division ?? districts.find((d) => d.id === form.districtId)?.division ?? '')} onChange={(e) => set('division', e.target.value)} placeholder="e.g. Dhaka" />
          </Field>
          <Field label="District">
            <select className="input" value={String(form.districtId ?? '')} onChange={(e) => { set('districtId', e.target.value ? Number(e.target.value) : undefined); set('upazilaId', undefined); set('division', districts.find((d) => d.id === Number(e.target.value))?.division ?? ''); }}>
              <option value="">Select district</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.nameen}</option>)}
            </select>
          </Field>
          <Field label="Upazila">
            <select className="input" value={String(form.upazilaId ?? '')} onChange={(e) => set('upazilaId', e.target.value ? Number(e.target.value) : undefined)} disabled={!form.districtId}>
              <option value="">Select upazila</option>
              {upazilas.map((u) => <option key={u.id} value={u.id}>{u.nameen}</option>)}
            </select>
          </Field>
          <Field label="Union"><input className="input" value={String(form.unionName ?? '')} onChange={(e) => set('unionName', e.target.value)} /></Field>
          <Field label="Area / address"><input className="input" value={String(form.area ?? '')} onChange={(e) => set('area', e.target.value)} /></Field>
          <Field label="Emergency contact name"><input className="input" value={String(form.emergencyContactName ?? '')} onChange={(e) => set('emergencyContactName', e.target.value)} /></Field>
          <Field label="Emergency contact phone"><input className="input" value={String(form.emergencyContactPhone ?? '')} onChange={(e) => set('emergencyContactPhone', e.target.value)} /></Field>
          <Field label="Last donation date"><input className="input" type="date" value={String(form.lastDonatedAt ?? '').slice(0, 10)} onChange={(e) => set('lastDonatedAt', e.target.value || undefined)} /></Field>
          <Field label="Volunteer organization">
            <select className="input" value={String(form.orgId ?? '')} onChange={(e) => set('orgId', e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">None</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="Notes"><input className="input" value={String(form.notes ?? '')} onChange={(e) => set('notes', e.target.value)} placeholder="Conditions, preferences…" /></Field>
        </div>
        <label className="row" style={{ marginTop: 10, gap: 8 }}>
          <input type="checkbox" checked={!!form.consentGivenAt} onChange={(e) => set('consentGivenAt', e.target.checked ? new Date().toISOString() : undefined)} />
          <span>I consent to be listed as a blood donor and receive blood-request notifications.</span>
        </label>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" disabled={saving || !form.bloodGroup} onClick={save}>{saving ? 'Saving…' : 'Save profile'}</button>
          <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </Modal>
    </div>
  );
}
