'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, fmtBdt, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

// Oracle normalizes keys to lowercase — fields arrive as e.g. consultationfeebdt, districtname.
interface Doctor { id: number; name: string; specialty: string; qualifications: string; facilityname: string; consultationfeebdt: number; districtname: string; isverified: number }
interface Hospital { id: number; name: string; hospitaltype: string; districtname: string; address: string; phone: string; hasemergency: number }
interface Appt { id: number; status: string; scheduled_at: string; appt_type: string; reason: string; doctorname: string; fee_bdt: number }
interface Record { id: number; recordtype: string; title: string; description: string; createdat: string }

const TABS = [{ id: 'Doctors', label: 'Doctors' }, { id: 'Hospitals', label: 'Hospitals' }, { id: 'Appointments', label: 'Appointments' }, { id: 'Records', label: 'Records' }] as const;

export default function HealthPage() {
  const [tab, setTab] = useState<string>('Doctors');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [appts, setAppts] = useState<Appt[]>([]);
  const [records, setRecords] = useState<Record[]>([]);
  const [specialty, setSpecialty] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [book, setBook] = useState<Doctor | null>(null);
  const [when, setWhen] = useState('');
  const [type, setType] = useState<'IN_PERSON' | 'VIDEO'>('IN_PERSON');
  const [reason, setReason] = useState('');

  function load() {
    setLoading(true); setError(null);
    const jobs: Promise<void>[] = [
      apiFetch<Doctor[]>(`/health/doctors?limit=50${specialty ? `&specialty=${encodeURIComponent(specialty)}` : ''}`).then(setDoctors),
      apiFetch<Hospital[]>('/health/hospitals?limit=50').then(setHospitals),
      apiFetch<Appt[]>('/health/appointments').then(setAppts).catch(() => setAppts([])),
      apiFetch<Record[]>('/health/records').then(setRecords).catch(() => setRecords([])),
    ];
    Promise.all(jobs).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, [specialty]); // eslint-disable-line

  async function submitBook() {
    if (!book || !when) return;
    try {
      await apiFetch('/health/appointments', { method: 'POST', body: JSON.stringify({ doctorId: book.id, scheduledAt: new Date(when).toISOString(), apptType: type, reason }) });
      toast('Appointment requested'); setBook(null); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Booking failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Health" sub="Find doctors & hospitals, book appointments, keep records" />
      <Tabs tabs={[...TABS]} active={tab} onChange={(t) => setTab(t as (typeof TABS)[number]['id'])} />
      {tab === 'Doctors' && (
        <>
          <input className="input" placeholder="Search specialty…" value={specialty} onChange={(e) => setSpecialty(e.target.value)} style={{ margin: '12px 0', maxWidth: 320 }} />
          {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : doctors.length === 0 ? <Empty>No doctors found</Empty> : (
            <div className="grid-2">
              {doctors.map((d) => (
                <div key={d.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{d.name}</strong>{d.isverified ? <Badge tone="ok">Verified</Badge> : null}
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>{d.specialty} · {d.facilityname}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{d.qualifications} · {d.districtname}</div>
                  <div style={{ marginTop: 6 }}><strong>{fmtBdt(d.consultationfeebdt)}</strong><span className="muted" style={{ fontSize: 12 }}>/consult</span></div>
                  <button className="btn primary sm" style={{ marginTop: 8 }} onClick={() => { setBook(d); setWhen(''); setType('IN_PERSON'); }}>Book</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 'Hospitals' && (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {hospitals.map((h) => (
            <div key={h.id} className="card">
              <strong>{h.name}</strong> {h.hasemergency ? <Badge tone="danger">Emergency</Badge> : null}
              <div className="muted" style={{ fontSize: 13 }}>{h.hospitaltype} · {h.districtname}</div>
              <div className="muted" style={{ fontSize: 12 }}>{h.address}{h.phone ? ` · ${h.phone}` : ''}</div>
            </div>
          ))}
        </div>
      )}
      {tab === 'Appointments' && (
        <div className="card" style={{ marginTop: 12 }}>
          {appts.length === 0 ? <Empty>No appointments yet</Empty> : appts.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div><strong>{a.doctorname || 'Hospital visit'}</strong><div className="muted" style={{ fontSize: 12 }}>{new Date(a.scheduled_at).toLocaleString()} · {a.appt_type === 'VIDEO' ? 'Video' : 'In person'}{a.reason ? ` · ${a.reason}` : ''}</div></div>
              <Badge tone={a.status === 'CONFIRMED' ? 'ok' : a.status === 'CANCELLED' ? 'danger' : 'warn'}>{a.status}</Badge>
            </div>
          ))}
        </div>
      )}
      {tab === 'Records' && (
        <div className="card" style={{ marginTop: 12 }}>
          {records.length === 0 ? <Empty>No health records</Empty> : records.map((r) => (
            <div key={r.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <strong>{r.title}</strong> <Badge tone="muted">{r.recordtype}</Badge>
              <div className="muted" style={{ fontSize: 12 }}>{r.description || ''} · {new Date(r.createdat).toLocaleDateString()}</div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!book} onClose={() => setBook(null)} title={`Book — ${book?.name ?? ''}`}>
        <Field label="Date & time"><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value as 'IN_PERSON' | 'VIDEO')}>
            <option value="IN_PERSON">In person</option><option value="VIDEO">Video consult</option>
          </select>
        </Field>
        <Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <button className="btn primary" onClick={submitBook} disabled={!when}>Request appointment</button>
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Submitted as a request — the clinic confirms it.</p>
      </Modal>
    </div>
  );
}
