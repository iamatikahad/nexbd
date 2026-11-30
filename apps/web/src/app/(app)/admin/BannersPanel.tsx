'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Empty, ErrorBox, Field, Spinner, toast } from '@/components/ui';

interface DayEvent {
  id: number;
  title: string;
  greeting?: string | null;
  theme?: string | null;
  imageUrl?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  monthDay?: string | null;
  priority?: number;
  enabled?: number;
  notes?: string | null;
}

interface FormState {
  title: string;
  greeting: string;
  theme: string;
  imageUrl: string;
  startDate: string;
  endDate: string;
  monthDay: string;
  priority: string;
  enabled: boolean;
  notes: string;
}

const EMPTY_FORM: FormState = {
  title: '', greeting: '', theme: 'default', imageUrl: '',
  startDate: '', endDate: '', monthDay: '', priority: '0',
  enabled: true, notes: '',
};

const THEMES = [
  'default', 'independence', 'victory', 'genocide', 'language', 'boishakh',
  'newyear', 'somoy', 'workers', 'uprising', 'womens', 'armedforces',
  'eid', 'ramadan', 'puja', 'buddha', 'christmas',
];

function toForm(e: DayEvent): FormState {
  return {
    title: e.title ?? '',
    greeting: e.greeting ?? '',
    theme: e.theme ?? 'default',
    imageUrl: e.imageUrl ?? '',
    startDate: e.startDate ? String(e.startDate).slice(0, 10) : '',
    endDate: e.endDate ? String(e.endDate).slice(0, 10) : '',
    monthDay: e.monthDay ?? '',
    priority: String(e.priority ?? 0),
    enabled: !!e.enabled,
    notes: e.notes ?? '',
  };
}

export function BannersPanel() {
  const [events, setEvents] = useState<DayEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setEvents(await apiFetch<DayEvent[]>('/admin/special-days')); }
    catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  function startCreate() { setEditingId(null); setForm({ ...EMPTY_FORM }); }
  function startEdit(e: DayEvent) { setEditingId(e.id); setForm(toForm(e)); }

  async function save() {
    if (!form?.title.trim()) { toast('Title is required', 'err'); return; }
    setBusy(true);
    try {
      const body = {
        title: form.title.trim(),
        greeting: form.greeting || undefined,
        theme: form.theme,
        imageUrl: form.imageUrl || null,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        monthDay: form.monthDay || null,
        priority: Number(form.priority) || 0,
        enabled: form.enabled,
        notes: form.notes || undefined,
      };
      if (editingId) await apiFetch(`/admin/special-days/${editingId}`, { method: 'PUT', body: JSON.stringify(body) });
      else await apiFetch('/admin/special-days', { method: 'POST', body: JSON.stringify(body) });
      toast(editingId ? 'Banner updated' : 'Banner created', 'ok');
      setForm(null); setEditingId(null);
      await load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Save failed', 'err'); }
    finally { setBusy(false); }
  }

  async function toggleEnabled(e: DayEvent) {
    try {
      await apiFetch(`/admin/special-days/${e.id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !e.enabled }),
      });
      await load();
    } catch (err) { toast(err instanceof Error ? err.message : 'Update failed', 'err'); }
  }

  async function remove(e: DayEvent) {
    if (!confirm(`Delete "${e.title}"?`)) return;
    try {
      await apiFetch(`/admin/special-days/${e.id}`, { method: 'DELETE' });
      toast('Banner deleted', 'ok');
      await load();
    } catch (err) { toast(err instanceof Error ? err.message : 'Delete failed', 'err'); }
  }

  return (
    <div>
      <ErrorBox error={error} />
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div className="section-title" style={{ margin: 0 }}>Special Day Banners</div>
            <div className="muted small">Automatic date-based headers (Asia/Dhaka). Yearly events use MM-DD; dated events use start/end dates.</div>
          </div>
          {!form && <button className="btn primary" onClick={startCreate}>+ Add event</button>}
        </div>

        {form && (
          <div className="card" style={{ marginBottom: 14, background: 'var(--surface-2, #f8fafc)' }}>
            <div className="form-grid">
              <Field label="Title *"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Independence Day" /></Field>
              <Field label="Theme">
                <select className="input" value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
                  {THEMES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Greeting"><input className="input" value={form.greeting} onChange={(e) => setForm({ ...form, greeting: e.target.value })} placeholder="Shuvo ...!" /></Field>
              <Field label="Image URL (optional)"><input className="input" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://..." /></Field>
              <Field label="Yearly date (MM-DD)"><input className="input" value={form.monthDay} onChange={(e) => setForm({ ...form, monthDay: e.target.value })} placeholder="03-26" maxLength={5} /></Field>
              <Field label="Priority"><input className="input" type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} /></Field>
              <Field label="Start date"><input className="input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
              <Field label="End date"><input className="input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
            </div>
            <Field label="Notes"><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Approximate - verify Hijri date" /></Field>
            <label className="row" style={{ gap: 8, marginTop: 8 }}>
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
              <span>Enabled</span>
            </label>
            <div className="row mt-1" style={{ gap: 8 }}>
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Create banner'}</button>
              <button className="btn" onClick={() => { setForm(null); setEditingId(null); }}>Cancel</button>
            </div>
          </div>
        )}

        {loading ? <Spinner /> : events.length === 0 ? (
          <Empty>No banner events yet — add your first special day event above.</Empty>
        ) : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Event</th><th>Schedule</th><th>Theme</th><th>Priority</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{e.title}</div>
                    {e.greeting && <div className="muted tiny" style={{ maxWidth: 320 }}>{e.greeting}</div>}
                    {e.notes && <div className="muted tiny">{e.notes}</div>}
                  </td>
                  <td className="small">
                    {e.monthDay ? `Every year ${e.monthDay}` : `${e.startDate ?? '—'} → ${e.endDate ?? '—'}`}
                  </td>
                  <td><span className="badge">{e.theme}</span></td>
                  <td>{e.priority}</td>
                  <td><span className={`badge ${e.enabled ? '' : 'warn'}`}>{e.enabled ? 'ON' : 'OFF'}</span></td>
                  <td>
                    <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      <button className="btn small" onClick={() => startEdit(e)}>Edit</button>
                      <button className="btn small" onClick={() => toggleEnabled(e)}>{e.enabled ? 'Disable' : 'Enable'}</button>
                      <button className="btn small danger" onClick={() => remove(e)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
