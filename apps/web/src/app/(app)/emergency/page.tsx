'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Contact { id: number; name: string; phone: string; relation: string; isprimary: number }
interface Donor { id: number; name?: string; displayname?: string; bloodGroup?: string; bloodgroup?: string; status?: string; districtName?: string; districtname?: string; upazilaName?: string; upazilaname?: string; lastDonatedAt?: string; lastdonatedat?: string }
interface Hospital { id: number; name: string; type?: string; hospitaltype?: string; districtname?: string; phone: string; hasemergency?: number }
interface MyDonor { id: number; bloodgroup: string; available: number; lastdonatedat?: string; districtname?: string }

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function EmergencyPage() {
  const [tab, setTab] = useState('Contacts');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [donors, setDonors] = useState<Donor[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [myDonor, setMyDonor] = useState<MyDonor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [bloodGroup, setBloodGroup] = useState('');
  const [add, setAdd] = useState(false); const [cName, setCName] = useState(''); const [cPhone, setCPhone] = useState(''); const [cRel, setCRel] = useState('');
  const [donorForm, setDonorForm] = useState(false); const [dGroup, setDGroup] = useState('O+'); const [dAvail, setDAvail] = useState(true);

  function load() {
    setLoading(true); setError(null);
    Promise.all([
      apiFetch<Contact[]>('/emergency/contacts').then(setContacts).catch(() => setContacts([])),
      // full donor search + registration now lives in the Blood module
      apiFetch<{ items?: Donor[] } | Donor[]>(`/blood/donors/search?limit=30${bloodGroup ? `&bloodGroup=${bloodGroup}` : ''}`).then((r) => setDonors(Array.isArray(r) ? r : (r.items ?? []))).catch(() => setDonors([])),
      apiFetch<Hospital[]>('/emergency/hospitals').then(setHospitals).catch(() => setHospitals([])),
      apiFetch<MyDonor | null>('/emergency/blood-donor/me').then(setMyDonor).catch(() => setMyDonor(null)),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, [bloodGroup]); // eslint-disable-line

  async function addContact() {
    try { await apiFetch('/emergency/contacts', { method: 'POST', body: JSON.stringify({ name: cName, phone: cPhone, relation: cRel || undefined }) }); toast('Contact added'); setAdd(false); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function removeContact(id: number) {
    try { await apiFetch(`/emergency/contacts/${id}`, { method: 'DELETE' }); toast('Removed'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function saveDonor() {
    try { await apiFetch('/emergency/blood-donor/me', { method: 'PUT', body: JSON.stringify({ bloodGroup: dGroup, available: dAvail }) }); toast('Donor profile saved'); setDonorForm(false); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Emergency" sub="Contacts, blood donors & nearby hospitals — call 999 for real emergencies">
        <button className="btn primary sm" onClick={() => setDonorForm(true)}>{myDonor ? 'Edit donor profile' : 'Become a donor'}</button>
      </PageHeader>
      {myDonor && <div className="card" style={{ marginBottom: 12 }}><Badge tone="danger">{myDonor.bloodgroup}</Badge> <strong>You are registered as a blood donor</strong>{myDonor.available ? ' · available' : ' · unavailable'}{myDonor.lastdonatedat ? <div className="muted" style={{ fontSize: 12 }}>Last donated: {new Date(myDonor.lastdonatedat).toLocaleDateString()}</div> : null}<div className="muted" style={{ fontSize: 12 }}><a href="/blood">Open Blood module →</a></div></div>}
      <Tabs tabs={[{id:'Contacts',label:'Contacts'},{id:'Blood Donors',label:'Blood Donors'},{id:'Hospitals',label:'Hospitals'}]} active={tab} onChange={setTab} />
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          {tab === 'Contacts' && (
            <div className="card" style={{ marginTop: 12 }}>
              <button className="btn sm" style={{ marginBottom: 8 }} onClick={() => setAdd(true)}>+ Add contact</button>
              {contacts.length === 0 ? <Empty>No emergency contacts</Empty> : contacts.map((c) => (
                <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div><strong>{c.name}</strong>{c.isprimary ? <Badge tone="ok">Primary</Badge> : null}{c.relation ? <span className="muted"> · {c.relation}</span> : null}<div className="muted" style={{ fontSize: 12 }}>{c.phone}</div></div>
                  <button className="btn sm" onClick={() => removeContact(c.id)}>Remove</button>
                </div>
              ))}
            </div>
          )}
          {tab === 'Blood Donors' && (
            <>
              <select className="input" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} style={{ margin: '12px 0', maxWidth: 160 }}>
                <option value="">All groups</option>{BLOOD.map((g) => <option key={g}>{g}</option>)}
              </select>
              <div className="grid-2">
                {donors.length === 0 ? <Empty>No donors found</Empty> : donors.map((d) => (
                  <div key={d.id} className="card"><Badge tone="danger">{d.bloodGroup ?? d.bloodgroup}</Badge> <strong>{d.name ?? d.displayname ?? 'Donor'}</strong>{d.status && d.status !== 'VERIFIED' ? <Badge tone="warn">{d.status}</Badge> : null}<div className="muted" style={{ fontSize: 13 }}>{[d.districtName ?? d.districtname, d.upazilaName ?? d.upazilaname].filter(Boolean).join(', ')}</div></div>
                ))}
              </div>
            </>
          )}
          {tab === 'Hospitals' && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {hospitals.map((h) => (
                <div key={h.id} className="card"><strong>{h.name}</strong> {h.hasemergency ? <Badge tone="danger">24/7 ER</Badge> : null}<div className="muted" style={{ fontSize: 13 }}>{h.hospitaltype ?? h.type ?? ''} · {h.districtname ?? ''}</div><div className="muted" style={{ fontSize: 12 }}>{h.phone || ''}</div></div>
              ))}
            </div>
          )}
        </>
      )}
      <Modal open={add} onClose={() => setAdd(false)} title="Add emergency contact">
        <Field label="Name"><input className="input" value={cName} onChange={(e) => setCName(e.target.value)} /></Field>
        <Field label="Phone"><input className="input" value={cPhone} onChange={(e) => setCPhone(e.target.value)} /></Field>
        <Field label="Relation"><input className="input" value={cRel} onChange={(e) => setCRel(e.target.value)} placeholder="e.g. Spouse, Parent" /></Field>
        <button className="btn primary" onClick={addContact}>Save</button>
      </Modal>
      <Modal open={donorForm} onClose={() => setDonorForm(false)} title="Blood donor profile">
        <Field label="Blood group">
          <select className="input" value={dGroup} onChange={(e) => setDGroup(e.target.value)}>{BLOOD.map((g) => <option key={g}>{g}</option>)}</select>
        </Field>
        <Field label="Currently available"><input type="checkbox" checked={dAvail} onChange={(e) => setDAvail(e.target.checked)} /></Field>
        <div className="muted" style={{ fontSize: 12 }}>For full donor profile, location & privacy settings use the Blood module.</div>
        <button className="btn primary" onClick={saveDonor}>Save</button>
      </Modal>
    </div>
  );
}
