'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { localizedName } from '@/lib/text';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface Business {
  id: number; name: string; name_bn?: string | null; business_type?: string | null;
  description?: string | null; address?: string | null; district?: string | null; upazila?: string | null;
  phone?: string | null; email?: string | null; status: string; verified_at?: string | null;
  myRole?: string;
}
interface StaffMember { id: number; user_id?: number; role: string; status: string; createdAt?: string; username?: string | null; display_name?: string | null; phone?: string | null }
interface DirectoryBusiness { id: number; name: string; name_bn?: string | null; business_type?: string | null; district?: string | null; status: string; verified_at?: string | null; owner_username?: string }
interface Ad { id: number; title: string; body?: string | null; placement?: string; budget_bdt?: number | null; spent_bdt?: number; status: string; starts_at?: string; ends_at?: string; created_at: string }
interface Analytics { ads: { status: string; cnt: number; spent: number }[]; orders: { orders: number; revenue: number } | null }

type Tab = 'mine' | 'directory' | 'ads' | 'analytics' | 'chat';

export default function BusinessPage() {
  const [tab, setTab] = useState<Tab>('mine');
  const [business, setBusiness] = useState<Business | null>(null);
  const [directory, setDirectory] = useState<DirectoryBusiness[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', nameBn: '', businessType: 'SHOP', description: '', address: '', district: '', upazila: '', phone: '', email: '' });
  const [showAdForm, setShowAdForm] = useState(false);
  const [adForm, setAdForm] = useState({ title: '', body: '', targetUrl: '', placement: 'FEED', budgetBdt: '' });
  const [q, setQ] = useState('');
  const [chatSettings, setChatSettings] = useState<any>(null);
  const [chatAgents, setChatAgents] = useState<any[]>([]);
  const [chatForm, setChatForm] = useState({ autoReplyEnabled: false, welcomeMessage: '', awayMessage: '', awayFrom: '', awayTo: '', quickReplies: '' });
  const [agentId, setAgentId] = useState('');
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffForm, setStaffForm] = useState({ userId: '', role: 'STAFF' });

  const loadStaff = useCallback(async () => {
    try { setStaff(await apiFetch<StaffMember[]>('/business/staff')); }
    catch (e) { setError(e); }
  }, []);

  const loadMine = useCallback(async () => {
    try {
      const [b, a, an] = await Promise.all([
        apiFetch<Business | null>('/businesses/me'),
        apiFetch<Ad[]>('/ads/mine'),
        apiFetch<Analytics>('/business/analytics').catch(() => null),
      ]);
      setBusiness(b); setAds(a); setAnalytics(an);
      if (b?.myRole === 'OWNER') loadStaff();
    } catch (e) { setError(e); }
  }, []);

  async function addStaff() {
    if (!staffForm.userId) return;
    setBusy('staff');
    try {
      await apiFetch('/business/staff', {
        method: 'POST',
        body: JSON.stringify({ userId: Number(staffForm.userId), staffRole: staffForm.role }),
      });
      setStaffForm({ userId: '', role: 'STAFF' });
      await loadStaff();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function updateStaffRole(staffId: number, userId: number | undefined, role: string) {
    // No dedicated role-update endpoint: re-POST updates role via MERGE upsert.
    if (userId == null) return;
    try {
      await apiFetch('/business/staff', { method: 'POST', body: JSON.stringify({ userId, staffRole: role }) });
      await loadStaff();
    } catch (e) { setError(e); }
  }

  async function removeStaff(staffId: number) {
    try {
      await apiFetch(`/business/staff/${staffId}/remove`, { method: 'POST' });
      await loadStaff();
    } catch (e) { setError(e); }
  }

  const loadDirectory = useCallback(async () => {
    try { setDirectory(await apiFetch<DirectoryBusiness[]>(`/businesses${q ? `?q=${encodeURIComponent(q)}` : ''}`)); }
    catch (e) { setError(e); }
  }, [q]);

  const loadChatTools = useCallback(async (bizId: number) => {
    try {
      const [s, a] = await Promise.all([
        apiFetch<any>(`/chat/businesses/${bizId}/chat-settings`),
        apiFetch<any[]>(`/chat/businesses/${bizId}/chat-agents`),
      ]);
      setChatSettings(s); setChatAgents(a);
      setChatForm({
        autoReplyEnabled: !!s?.autoReplyEnabled,
        welcomeMessage: s?.welcomeMessage ?? '',
        awayMessage: s?.awayMessage ?? '',
        awayFrom: s?.awayFrom ?? '', awayTo: s?.awayTo ?? '',
        quickReplies: s?.quickReplies ? JSON.stringify(s.quickReplies) : '',
      });
    } catch (e) { setError(e); }
  }, []);

  useEffect(() => {
    if (business?.id && (tab === 'chat' || tab === 'mine')) loadChatTools(business.id);
  }, [business, tab, loadChatTools]);

  async function saveChatSettings() {
    if (!business?.id) return;
    setBusy('chatset');
    try {
      await apiFetch(`/chat/businesses/${business.id}/chat-settings`, {
        method: 'PUT',
        body: JSON.stringify({
          autoReplyEnabled: chatForm.autoReplyEnabled,
          welcomeMessage: chatForm.welcomeMessage || undefined,
          awayMessage: chatForm.awayMessage || undefined,
          awayFrom: chatForm.awayFrom || undefined,
          awayTo: chatForm.awayTo || undefined,
          quickReplies: chatForm.quickReplies || undefined,
        }),
      });
      await loadChatTools(business.id);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function addAgent() {
    const uid = parseInt(agentId, 10);
    if (!uid || !business?.id) return;
    setBusy('agent');
    try {
      await apiFetch(`/chat/businesses/${business.id}/chat-agents`, {
        method: 'POST', body: JSON.stringify({ userId: uid }),
      });
      setAgentId(''); await loadChatTools(business.id);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function removeAgent(uid: number) {
    if (!business?.id) return;
    try {
      await apiFetch(`/chat/businesses/${business.id}/chat-agents/${uid}`, { method: 'DELETE' });
      await loadChatTools(business.id);
    } catch (e) { setError(e); }
  }

  useEffect(() => {
    (async () => {
      try { await Promise.all([loadMine(), loadDirectory()]); }
      finally { setLoading(false); }
    })();
  }, [loadMine, loadDirectory]);

  function switchTab(t: Tab) {
    setTab(t);
    if (t === 'directory') loadDirectory();
    if (t === 'mine' || t === 'ads' || t === 'analytics') loadMine();
  }

  async function register() {
    setBusy('reg');
    try {
      await apiFetch('/businesses/register', { method: 'POST', body: JSON.stringify({ ...form, email: form.email || undefined }) });
      setShowForm(false); await loadMine();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function createAd() {
    setBusy('ad');
    try {
      await apiFetch('/ads', {
        method: 'POST',
        body: JSON.stringify({
          title: adForm.title, body: adForm.body || undefined, targetUrl: adForm.targetUrl || undefined,
          placement: adForm.placement, budgetBdt: adForm.budgetBdt ? Number(adForm.budgetBdt) : undefined,
        }),
      });
      setShowAdForm(false);
      setAdForm({ title: '', body: '', targetUrl: '', placement: 'FEED', budgetBdt: '' });
      await loadMine();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Business Suite"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'mine', label: 'My Business' },
        { id: 'directory', label: 'Directory' },
        { id: 'ads', label: `Ads (${ads.length})` },
        { id: 'analytics', label: 'Analytics' },
        ...(business ? [{ id: 'chat' as Tab, label: 'Chat & Inbox' }] : []),
      ]} active={tab} onChange={switchTab} />

      {tab === 'mine' && (
        <div>
          {!business ? (
            <div className="card" style={{ maxWidth: 640 }}>
              <div className="section-title">Register your business</div>
              <p className="muted">Business accounts are verified by admins. Verified businesses get a badge and can run ads.</p>
              {showForm ? (
                <div className="form-grid">
                  <div className="form-row">
                    <Field label="Name (English) *"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                    <Field label="Name (বাংলা)"><input className="input" value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} /></Field>
                  </div>
                  <div className="form-row">
                    <Field label="Business type">
                      <select className="input" value={form.businessType} onChange={(e) => setForm({ ...form, businessType: e.target.value })}>
                        {['SHOP', 'RESTAURANT', 'SERVICES', 'MANUFACTURING', 'TRADING', 'OTHER'].map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </Field>
                    <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
                  </div>
                  <Field label="Address"><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
                  <div className="form-row">
                    <Field label="District"><input className="input" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} /></Field>
                    <Field label="Upazila"><input className="input" value={form.upazila} onChange={(e) => setForm({ ...form, upazila: e.target.value })} /></Field>
                  </div>
                  <Field label="Email"><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
                  <Field label="Description"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" disabled={busy === 'reg' || !form.name.trim()} onClick={register}>Submit for verification</button>
                    <button className="btn ghost" onClick={() => setShowForm(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button className="btn" onClick={() => setShowForm(true)}>Register business</button>
              )}
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {/* Hero header */}
              <div style={{ background: 'linear-gradient(120deg, var(--brand) 0%, #7c5cff 55%, #f2c14e 130%)', padding: '28px 24px', color: '#fff', display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ width: 64, height: 64, borderRadius: 18, background: 'rgba(255,255,255,.18)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 800, flexShrink: 0, border: '1px solid rgba(255,255,255,.25)' }}>
                  {(business.name || 'B').charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{localizedName(business.name_bn, business.name)}</h2>
                    {business.verified_at && <span style={{ background: 'rgba(255,255,255,.2)', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>✓ Verified</span>}
                  </div>
                  <div style={{ opacity: .85, fontSize: 13, marginTop: 4 }}>{business.business_type} · {business.district}{business.upazila ? `, ${business.upazila}` : ''}</div>
                </div>
                <span style={{ background: business.status === 'ACTIVE' ? 'rgba(16,185,129,.25)' : 'rgba(245,158,11,.3)', color: '#fff', padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 700, border: '1px solid rgba(255,255,255,.3)' }}>{business.status}</span>
              </div>
              {/* Body */}
              <div style={{ padding: '20px 24px' }}>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, color: 'var(--text-muted)', marginBottom: business.description ? 14 : 0 }}>
                {business.address && <span>📍 {business.address}</span>}
                {business.phone && <span>📞 {business.phone}</span>}
                {business.email && <span>✉️ {business.email}</span>}
              </div>
              {business.description && <p style={{ whiteSpace: 'pre-wrap', margin: '0 0 14px', fontSize: 14, lineHeight: 1.6 }}>{business.description}</p>}
              {business.status !== 'ACTIVE' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 16px', marginBottom: 4 }}>
                  <span style={{ fontSize: 18 }}>⏳</span>
                  <div><strong style={{ fontSize: 13 }}>Pending verification</strong><div className="muted" style={{ fontSize: 12 }}>Ads and directory listing unlock after admin approval.</div></div>
                </div>
              )}
              {business.myRole === 'OWNER' && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <div className="section-title" style={{ fontSize: 14 }}>Team · your role: {business.myRole}</div>
                  {staff.map((s) => (
                    <div className="list-item" key={s.id}>
                      <div className="who">
                        <div className="name">{s.display_name || s.username || `User #${s.user_id}`}</div>
                        <div className="sub">{s.username ?? ''}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <select className="input" style={{ width: 'auto' }} value={s.role}
                          onChange={(e) => updateStaffRole(s.id, s.user_id, e.target.value)}>
                          {['ADMIN', 'MANAGER', 'STAFF'].map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                        <button className="btn sm ghost" onClick={() => removeStaff(s.id)}>Remove</button>
                      </div>
                    </div>
                  ))}
                  <div className="form-row" style={{ marginTop: 8 }}>
                    <input className="input" type="number" placeholder="User ID" value={staffForm.userId} onChange={(e) => setStaffForm({ ...staffForm, userId: e.target.value })} />
                    <select className="input" style={{ width: 'auto' }} value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}>
                      {['ADMIN', 'MANAGER', 'STAFF'].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <button className="btn sm" disabled={busy === 'staff' || !staffForm.userId} onClick={addStaff}>Add staff</button>
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Roles: OWNER/ADMIN manage everything · MANAGER manages orders & chat · STAFF views and replies.</div>
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'directory' && (
        <div className="card">
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="input" placeholder="Search businesses…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadDirectory()} />
            <button className="btn" onClick={loadDirectory}>Search</button>
          </div>
          {directory.length === 0 && <Empty>No verified businesses found.</Empty>}
          {directory.map((b) => (
            <div className="list-item" key={b.id} style={{ alignItems: 'center' }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg, var(--brand), #7c5cff)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16, flexShrink: 0 }}>
                {(b.name || 'B').charAt(0).toUpperCase()}
              </div>
              <div className="who">
                <div className="name">{localizedName(b.name_bn, b.name)} {b.verified_at ? <Badge>✓ verified</Badge> : null}</div>
                <div className="sub">{b.business_type} · {b.district} · @{b.owner_username}</div>
              </div>
              <Badge tone={statusTone(b.status)}>{b.status}</Badge>
            </div>
          ))}
        </div>
      )}

      {tab === 'ads' && (
        <div>
          <div style={{ marginBottom: 14 }}>
            <button className="btn" onClick={() => setShowAdForm(!showAdForm)}>{showAdForm ? 'Close' : '+ New ad campaign'}</button>
          </div>
          {showAdForm && (
            <div className="card" style={{ marginBottom: 16, maxWidth: 640 }}>
              <div className="form-grid">
                <Field label="Title *"><input className="input" value={adForm.title} onChange={(e) => setAdForm({ ...adForm, title: e.target.value })} /></Field>
                <Field label="Body"><textarea className="input" rows={2} value={adForm.body} onChange={(e) => setAdForm({ ...adForm, body: e.target.value })} /></Field>
                <div className="form-row">
                  <Field label="Placement">
                    <select className="input" value={adForm.placement} onChange={(e) => setAdForm({ ...adForm, placement: e.target.value })}>
                      {['FEED', 'BANNER', 'SEARCH', 'CHECKOUT'].map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </Field>
                  <Field label="Budget (৳)"><input className="input" type="number" min={0} value={adForm.budgetBdt} onChange={(e) => setAdForm({ ...adForm, budgetBdt: e.target.value })} /></Field>
                </div>
                <Field label="Target URL (optional)"><input className="input" value={adForm.targetUrl} onChange={(e) => setAdForm({ ...adForm, targetUrl: e.target.value })} /></Field>
                <button className="btn" disabled={busy === 'ad' || !adForm.title.trim()} onClick={createAd}>Submit for review</button>
              </div>
            </div>
          )}
          <div className="card">
            {ads.length === 0 && <Empty>No ad campaigns yet. Ads are reviewed by admins before going live.</Empty>}
            {ads.map((a) => (
              <div className="list-item" key={a.id}>
                <div className="who">
                  <div className="name">{a.title}</div>
                  <div className="sub">{a.placement} · budget {fmtBdt(a.budget_bdt)} · spent {fmtBdt(a.spent_bdt)} · {timeAgo(a.created_at)}</div>
                </div>
                <Badge tone={statusTone(a.status)}>{a.status}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'analytics' && (
        <div className="grid cols-2">
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700, fontSize: 14 }}>Ad campaigns</div>
            <div style={{ padding: '6px 0' }}>
            {!analytics || analytics.ads.length === 0 ? <div style={{ padding: '18px' }}><Empty>No ad data.</Empty></div> :
              analytics.ads.map((a) => (
                <div className="list-item" key={a.status}>
                  <div className="who"><div className="name">{a.status}</div><div className="sub">{a.cnt} campaign{a.cnt === 1 ? '' : 's'}</div></div>
                  <strong>{fmtBdt(a.spent)}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700, fontSize: 14 }}>Sales (if you're also a seller)</div>
            <div style={{ padding: '6px 0' }}>
            {!analytics?.orders ? <div style={{ padding: '18px' }}><Empty>No seller order data.</Empty></div> : (
              <>
                <div className="list-item"><span>Total orders</span><strong>{analytics.orders.orders}</strong></div>
                <div className="list-item"><span>Revenue</span><strong>{fmtBdt(analytics.orders.revenue)}</strong></div>
              </>
            )}
            </div>
          </div>
        </div>
      )}

      {tab === 'chat' && business && (
        <div className="grid cols-2">
          <div className="card">
            <div className="section-title">Auto-reply & messages</div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, marginBottom: 10 }}>
              <input type="checkbox" checked={chatForm.autoReplyEnabled}
                onChange={(e) => setChatForm({ ...chatForm, autoReplyEnabled: e.target.checked })} />
              Enable auto-reply for customer DMs
            </label>
            <Field label="Welcome message (first customer message)">
              <textarea className="input" rows={2} value={chatForm.welcomeMessage}
                onChange={(e) => setChatForm({ ...chatForm, welcomeMessage: e.target.value })} />
            </Field>
            <Field label="Away message">
              <textarea className="input" rows={2} value={chatForm.awayMessage}
                onChange={(e) => setChatForm({ ...chatForm, awayMessage: e.target.value })} />
            </Field>
            <div className="form-row">
              <Field label="Away from (HH:MM)">
                <input className="input" placeholder="22:00" value={chatForm.awayFrom}
                  onChange={(e) => setChatForm({ ...chatForm, awayFrom: e.target.value })} />
              </Field>
              <Field label="Away to (HH:MM)">
                <input className="input" placeholder="08:00" value={chatForm.awayTo}
                  onChange={(e) => setChatForm({ ...chatForm, awayTo: e.target.value })} />
              </Field>
            </div>
            <Field label="Quick replies (JSON array of {label, text})">
              <textarea className="input" rows={2} value={chatForm.quickReplies}
                onChange={(e) => setChatForm({ ...chatForm, quickReplies: e.target.value })} />
            </Field>
            <button className="btn" disabled={busy === 'chatset'} onClick={saveChatSettings}>
              {busy === 'chatset' ? 'Saving…' : 'Save chat settings'}
            </button>
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
              Auto-reply fires on the first customer DM (welcome) or during away hours.
              Per-conversation customer labels and agent assignment are managed inside
              each chat's Info → Settings panel.
            </p>
          </div>
          <div className="card">
            <div className="section-title">Support agents</div>
            <p className="muted" style={{ fontSize: 12 }}>Agents must be staff of this business. Assign conversations to an agent from the chat's settings panel.</p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input className="input" placeholder="Agent user ID" value={agentId}
                onChange={(e) => setAgentId(e.target.value)} />
              <button className="btn" disabled={busy === 'agent' || !agentId.trim()} onClick={addAgent}>Add</button>
            </div>
            {chatAgents.length === 0 && <Empty>No agents yet.</Empty>}
            {chatAgents.map((a) => (
              <div className="list-item" key={a.agentUserId ?? a.userId ?? a.agent_user_id}>
                <div className="who">
                  <div className="name">{a.display_name || a.username || `User #${a.agentUserId ?? a.userId}`}</div>
                  <div className="sub">@{a.username}{a.isPrimary ? ' · primary' : ''}</div>
                </div>
                <button className="btn ghost sm" onClick={() => removeAgent(Number(a.agentUserId ?? a.userId))}>Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


