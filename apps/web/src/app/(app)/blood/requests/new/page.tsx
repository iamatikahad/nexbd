'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Field, PageHeader, toast } from '@/components/ui';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const TYPES = ['NORMAL', 'URGENT', 'EMERGENCY', 'HOSPITAL', 'ORGANIZATION'];
const COMPONENTS = ['WHOLE_BLOOD', 'PRBC', 'PLASMA', 'PLATELETS', 'CRYO', 'OTHER'];

interface District { id: number; nameen: string; division?: string }
interface Upazila { id: number; districtid: number; nameen: string }
interface Hospital { id: number; name: string; districtid?: number }

export default function NewRequestPage() {
  const router = useRouter();
  const [districts, setDistricts] = useState<District[]>([]);
  const [upazilas, setUpazilas] = useState<Upazila[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState<Record<string, unknown>>({
    bloodGroup: 'O+', unitsNeeded: 1, component: 'WHOLE_BLOOD', requestType: 'NORMAL',
    priority: 'NORMAL', isEmergency: false,
  });

  useEffect(() => {
    apiFetch<District[]>('/geo/districts').then(setDistricts).catch(() => {});
    apiFetch<Hospital[]>('/emergency/hospitals').then(setHospitals).catch(() => {});
  }, []);
  useEffect(() => {
    if (!f.districtId) { setUpazilas([]); return; }
    apiFetch<Upazila[]>(`/geo/upazilas?districtId=${f.districtId}`).then(setUpazilas).catch(() => setUpazilas([]));
  }, [f.districtId]);

  function set(k: string, v: unknown) { setF((p) => ({ ...p, [k]: v })); }

  async function submit() {
    if (!f.patientName) { toast('Patient name is required', 'err'); return; }
    setSaving(true);
    try {
      const res = await apiFetch<{ id: number }>('/blood/requests', {
        method: 'POST',
        body: JSON.stringify({
          patientName: f.patientName,
          bloodGroup: f.bloodGroup,
          unitsNeeded: Number(f.unitsNeeded) || 1,
          component: f.component,
          requestType: f.requestType,
          hospitalId: f.hospitalId ? Number(f.hospitalId) : undefined,
          hospitalName: f.hospitalName || undefined,
          hospitalAddress: f.hospitalAddress || undefined,
          division: f.division || districts.find((d) => d.id === f.districtId)?.division || undefined,
          districtId: f.districtId ? Number(f.districtId) : undefined,
          upazilaId: f.upazilaId ? Number(f.upazilaId) : undefined,
          requiredDate: f.requiredDate || undefined,
          requiredTime: f.requiredTime || undefined,
          contactPerson: f.contactPerson || undefined,
          contactPhone: f.contactPhone || undefined,
          priority: f.isEmergency ? 'EMERGENCY' : f.priority,
          notes: f.notes || undefined,
          requesterRelation: f.requesterRelation || undefined,
          isEmergency: !!f.isEmergency,
        }),
      });
      toast(f.isEmergency ? 'Emergency alert sent to matching donors' : 'Request submitted');
      router.push(`/blood/requests/${res.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed', 'err');
      setSaving(false);
    }
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <PageHeader title="New Blood Request" sub="Requests for emergency cases are broadcast to matching donors immediately" />
      <div className="card">
        <div className="grid-2">
          <Field label="Patient name *"><input className="input" value={String(f.patientName ?? '')} onChange={(e) => set('patientName', e.target.value)} /></Field>
          <Field label="Blood group *">
            <select className="input" value={String(f.bloodGroup)} onChange={(e) => set('bloodGroup', e.target.value)}>
              {BLOOD.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Units needed"><input className="input" type="number" min={1} max={20} value={String(f.unitsNeeded)} onChange={(e) => set('unitsNeeded', e.target.value)} /></Field>
          <Field label="Component">
            <select className="input" value={String(f.component)} onChange={(e) => set('component', e.target.value)}>
              {COMPONENTS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
          </Field>
          <Field label="Request type">
            <select className="input" value={String(f.requestType)} onChange={(e) => { set('requestType', e.target.value); if (e.target.value === 'EMERGENCY') set('isEmergency', true); }}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Priority">
            <select className="input" value={String(f.priority)} onChange={(e) => set('priority', e.target.value)} disabled={!!f.isEmergency}>
              <option value="NORMAL">Normal</option>
              <option value="URGENT">Urgent</option>
              <option value="EMERGENCY">Emergency</option>
            </select>
          </Field>
          <Field label="Hospital">
            <select className="input" value={String(f.hospitalId ?? '')} onChange={(e) => set('hospitalId', e.target.value || undefined)}>
              <option value="">Select hospital (optional)</option>
              {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </Field>
          <Field label="Hospital name"><input className="input" value={String(f.hospitalName ?? '')} onChange={(e) => set('hospitalName', e.target.value)} placeholder="If not listed" /></Field>
          <Field label="Hospital address"><input className="input" value={String(f.hospitalAddress ?? '')} onChange={(e) => set('hospitalAddress', e.target.value)} /></Field>
          <Field label="District">
            <select className="input" value={String(f.districtId ?? '')} onChange={(e) => { set('districtId', e.target.value ? Number(e.target.value) : undefined); set('upazilaId', undefined); set('division', districts.find((d) => d.id === Number(e.target.value))?.division ?? ''); }}>
              <option value="">Select district</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.nameen}</option>)}
            </select>
          </Field>
          <Field label="Upazila">
            <select className="input" value={String(f.upazilaId ?? '')} onChange={(e) => set('upazilaId', e.target.value ? Number(e.target.value) : undefined)} disabled={!f.districtId}>
              <option value="">Select upazila</option>
              {upazilas.map((u) => <option key={u.id} value={u.id}>{u.nameen}</option>)}
            </select>
          </Field>
          <Field label="Required date"><input className="input" type="date" value={String(f.requiredDate ?? '')} onChange={(e) => set('requiredDate', e.target.value)} /></Field>
          <Field label="Required time"><input className="input" type="time" value={String(f.requiredTime ?? '')} onChange={(e) => set('requiredTime', e.target.value)} /></Field>
          <Field label="Contact person"><input className="input" value={String(f.contactPerson ?? '')} onChange={(e) => set('contactPerson', e.target.value)} /></Field>
          <Field label="Contact phone"><input className="input" value={String(f.contactPhone ?? '')} onChange={(e) => set('contactPhone', e.target.value)} /></Field>
          <Field label="Your relation to patient">
            <select className="input" value={String(f.requesterRelation ?? '')} onChange={(e) => set('requesterRelation', e.target.value)}>
              <option value="">Select</option>
              <option value="SELF">Myself</option>
              <option value="FAMILY">Family member</option>
              <option value="FRIEND">Friend</option>
              <option value="HOSPITAL">Hospital staff</option>
              <option value="OTHER">Other</option>
            </select>
          </Field>
        </div>
        <Field label="Additional information" hint="Never share passwords or financial details.">
          <textarea className="input" rows={3} value={String(f.notes ?? '')} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <label className="row" style={{ marginTop: 10, gap: 8 }}>
          <input type="checkbox" checked={!!f.isEmergency} onChange={(e) => { set('isEmergency', e.target.checked); if (e.target.checked) set('priority', 'EMERGENCY'); }} />
          <span><strong>Emergency request</strong> — instantly notifies all compatible available donors nearby. Only use for genuine emergencies.</span>
        </label>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" disabled={saving} onClick={submit}>{saving ? 'Submitting…' : 'Submit request'}</button>
          <button className="btn" onClick={() => router.back()}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
