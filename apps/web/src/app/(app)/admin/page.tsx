'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { localizedName } from '@/lib/text';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Stat, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';
import { BannersPanel } from './BannersPanel';

interface Stats {
  users?: { total: number; active: number };
  sellers?: { total: number; pending: number };
  restaurants?: { total: number; pending: number };
  products?: number;
  orders?: number;
  paymentsPaid?: number;
  openReports?: number;
  pendingMiniApps?: number;
  pendingAds?: number;
  businesses?: { total: number } | number;
}
interface AdminUser { id: number; username: string | null; display_name: string | null; phone: string | null; email: string | null; status: string; roles?: string | string[]; created_at?: string }
interface PendingItem { id: number; name?: string; business_name?: string; username?: string; display_name?: string; status: string; created_at?: string; [k: string]: unknown }
interface Report { id: number; reporter_id?: number; target_type?: string; target_id?: number; reason?: string; details?: string | null; status: string; created_at: string }
interface ModItem { id: number; content_type?: string; content_id?: number; reason?: string; status: string; created_at: string }
interface AuditRow { id: number; actor_id?: number; action?: string; entity_type?: string; entity_id?: number; details?: string | null; created_at: string }
interface MiniAppRow { id: number; name: string; name_bn?: string | null; status: string; developer_id?: number }
interface AdRow { id: number; title: string; status: string; advertiser_id?: number }
interface FraudOverview {
  invalidCallbackCount: number;
  failedPayments: { count: number; totalBdt: number };
  suspendedUsers: number; pendingVerifications: number; openTickets: number;
  recentFailedPayments: { id: number; payment_number?: string; paymentNumber?: string; amount_bdt?: number; amountBdt?: number; status: string; created_at?: string; createdAt?: string; payer?: string }[];
}
interface PlatformAnalytics {
  users: { total: number; newLast7d: number };
  posts: number;
  orders: { count: number; gmvBdt: number };
  payments: { paidCount: number; paidVolumeBdt: number };
  completedRides: number;
  messages: number;
  signupsByDay: { day: string; cnt: number }[];
}
interface ConfigRow { key: string; value: string; description?: string; updatedAt?: string }

type Tab = 'overview' | 'users' | 'approvals' | 'reports' | 'moderation' | 'miniapps' | 'ads' | 'fraud' | 'platform' | 'config' | 'audit' | 'banners';

const ENTITIES = ['sellers', 'restaurants', 'businesses', 'drivers', 'delivery_partners'] as const;
type Entity = typeof ENTITIES[number];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pending, setPending] = useState<Record<string, PendingItem[]>>({});
  const [reports, setReports] = useState<Report[]>([]);
  const [moderation, setModeration] = useState<ModItem[]>([]);
  const [miniapps, setMiniapps] = useState<MiniAppRow[]>([]);
  const [ads, setAds] = useState<AdRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [fraud, setFraud] = useState<FraudOverview | null>(null);
  const [platform, setPlatform] = useState<PlatformAnalytics | null>(null);
  const [config, setConfig] = useState<ConfigRow[]>([]);
  const [configForm, setConfigForm] = useState({ key: '', value: '', description: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | string | null>(null);

  const [uq, setUq] = useState('');
  const [ustatus, setUstatus] = useState('');
  const [roleInput, setRoleInput] = useState<Record<number, string>>({});
  const [entityTab, setEntityTab] = useState<Entity>('sellers');

  const loadStats = useCallback(async () => {
    try { setStats(await apiFetch<Stats>('/admin/stats')); } catch (e) { setError(e); }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (uq) params.set('q', uq);
      if (ustatus) params.set('status', ustatus);
      const res = await apiFetch<AdminUser[] | { items: AdminUser[] }>(`/admin/users?${params}`);
      setUsers(Array.isArray(res) ? res : res.items ?? []);
    } catch (e) { setError(e); }
  }, [uq, ustatus]);

  const loadPending = useCallback(async () => {
    try {
      const entries = await Promise.all(ENTITIES.map(async (e) => [e, await apiFetch<PendingItem[]>(`/admin/pending/${e}`).catch(() => [])] as const));
      setPending(Object.fromEntries(entries));
    } catch (e) { setError(e); }
  }, []);

  const loadTab = useCallback(async (t: Tab) => {
    try {
      if (t === 'overview') await loadStats();
      else if (t === 'users') await loadUsers();
      else if (t === 'approvals') await loadPending();
      else if (t === 'reports') setReports(await apiFetch<Report[]>('/admin/reports'));
      else if (t === 'moderation') setModeration(await apiFetch<ModItem[]>('/admin/moderation'));
      else if (t === 'miniapps') setMiniapps(await apiFetch<MiniAppRow[]>('/admin/miniapps/pending'));
      else if (t === 'ads') setAds(await apiFetch<AdRow[]>('/admin/ads/pending'));
      else if (t === 'fraud') setFraud(await apiFetch<FraudOverview>('/admin/fraud'));
      else if (t === 'platform') setPlatform(await apiFetch<PlatformAnalytics>('/admin/analytics/platform'));
      else if (t === 'config') setConfig(await apiFetch<ConfigRow[]>('/admin/config'));
      else if (t === 'audit') setAudit(await apiFetch<AuditRow[]>('/admin/audit-logs?limit=200'));
    } catch (e) { setError(e); }
  }, [loadStats, loadUsers, loadPending]);

  useEffect(() => { loadTab('overview').finally(() => setLoading(false)); }, [loadTab]);

  function switchTab(t: Tab) { setTab(t); loadTab(t); }

  async function userStatus(id: number, status: string) {
    setBusy(`us${id}`);
    try { await apiFetch(`/admin/users/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }); await loadUsers(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function assignRole(id: number, remove = false) {
    const role = (roleInput[id] ?? '').trim().toUpperCase();
    if (!role) return;
    setBusy(`role${id}`);
    try {
      await apiFetch(`/admin/users/${id}/roles${remove ? '/remove' : ''}`, { method: 'POST', body: JSON.stringify({ role }) });
      await loadUsers();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function entityStatus(entity: Entity, id: number, status: string) {
    setBusy(`e${id}`);
    try { await apiFetch(`/admin/entities/${entity}/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }); await loadPending(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function resolveReport(id: number, status: string) {
    const note = status === 'RESOLVED' ? (prompt('Resolution note (optional):') ?? '') : undefined;
    setBusy(`r${id}`);
    try { await apiFetch(`/admin/reports/${id}/resolve`, { method: 'POST', body: JSON.stringify({ status, note }) }); await loadTab('reports'); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function reviewContent(id: number, action: 'APPROVED' | 'REJECTED') {
    const note = action === 'REJECTED' ? (prompt('Rejection reason:') ?? '') : undefined;
    setBusy(`m${id}`);
    try { await apiFetch(`/admin/moderation/${id}/review`, { method: 'POST', body: JSON.stringify({ action, note }) }); await loadTab('moderation'); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function miniAppReview(id: number, action: 'PUBLISHED' | 'REJECTED') {
    const note = action === 'REJECTED' ? (prompt('Rejection reason:') ?? '') : undefined;
    setBusy(`ma${id}`);
    try { await apiFetch(`/admin/miniapps/${id}/review`, { method: 'POST', body: JSON.stringify({ action, note }) }); await loadTab('miniapps'); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function adReview(id: number, action: 'ACTIVE' | 'REJECTED') {
    setBusy(`ad${id}`);
    try { await apiFetch(`/admin/ads/${id}/review`, { method: 'POST', body: JSON.stringify({ action }) }); await loadTab('ads'); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function saveConfig() {
    if (!configForm.key.trim() || configForm.value === '') return;
    setBusy('cfg'); setError(null);
    try {
      await apiFetch('/admin/config', { method: 'POST', body: JSON.stringify(configForm) });
      setConfigForm({ key: '', value: '', description: '' });
      await loadTab('config');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  if (loading) return <Spinner />;

  const statCards: { label: string; value: React.ReactNode }[] = stats ? [
    { label: 'Users (total)', value: stats.users?.total ?? '—' },
    { label: 'Active users', value: stats.users?.active ?? '—' },
    { label: 'Sellers', value: `${stats.sellers?.total ?? 0} (${stats.sellers?.pending ?? 0} pending)` },
    { label: 'Restaurants', value: `${stats.restaurants?.total ?? 0} (${stats.restaurants?.pending ?? 0} pending)` },
    { label: 'Products', value: stats.products ?? '—' },
    { label: 'Orders', value: stats.orders ?? '—' },
    { label: 'Paid payments', value: fmtBdt(stats.paymentsPaid ?? 0) },
    { label: 'Businesses', value: typeof stats.businesses === 'object' ? stats.businesses?.total : stats.businesses ?? '—' },
    { label: 'Open reports', value: stats.openReports ?? 0 },
    { label: 'Pending mini apps', value: stats.pendingMiniApps ?? 0 },
    { label: 'Pending ads', value: stats.pendingAds ?? 0 },
  ] : [];

  return (
    <div>
      <PageHeader title={"Admin"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'overview', label: 'Overview' },
        { id: 'users', label: 'Users' },
        { id: 'approvals', label: 'Approvals' },
        { id: 'reports', label: `Reports${stats?.openReports ? ` (${stats.openReports})` : ''}` },
        { id: 'moderation', label: 'Moderation' },
        { id: 'miniapps', label: 'Mini Apps' },
        { id: 'ads', label: 'Ads' },
        { id: 'fraud', label: 'Fraud' },
        { id: 'platform', label: 'Analytics' },
        { id: 'config', label: 'Config' },
        { id: 'audit', label: 'Audit Log' },
        { id: 'banners', label: 'Banners' },
      ]} active={tab} onChange={switchTab} />

      {tab === 'overview' && stats && (
        <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          {statCards.map((s) => <Stat key={s.label} label={s.label} value={s.value} />)}
        </div>
      )}

      {tab === 'users' && (
        <div className="card">
          <div className="form-row" style={{ marginBottom: 12 }}>
            <Field label="Search"><input className="input" value={uq} onChange={(e) => setUq(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadUsers()} placeholder="username, name, phone" /></Field>
            <Field label="Status">
              <select className="input" value={ustatus} onChange={(e) => setUstatus(e.target.value)}>
                <option value="">All</option>
                {['ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED', 'PENDING'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}><button className="btn" onClick={loadUsers}>Search</button></div>
          </div>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>ID</th><th>User</th><th>Contact</th><th>Roles</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td><strong>{u.display_name || u.username || `User #${u.id}`}</strong><div className="muted" style={{ fontSize: 12 }}>@{u.username}</div></td>
                  <td><div style={{ fontSize: 13 }}>{u.phone}</div><div className="muted" style={{ fontSize: 12 }}>{u.email}</div></td>
                  <td>{(Array.isArray(u.roles) ? u.roles : (u.roles ?? '').split(',').filter(Boolean)).map((r) => <Badge key={r} tone={r.includes('ADMIN') ? 'warn' : 'muted'}>{r}</Badge>)}</td>
                  <td><Badge tone={statusTone(u.status)}>{u.status}</Badge></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {u.status === 'ACTIVE'
                        ? <button className="btn sm ghost" disabled={busy === `us${u.id}`} onClick={() => userStatus(u.id, 'SUSPENDED')}>Suspend</button>
                        : <button className="btn sm" disabled={busy === `us${u.id}`} onClick={() => userStatus(u.id, 'ACTIVE')}>Activate</button>}
                      <input className="input" style={{ width: 110, padding: '6px 8px', fontSize: 13 }} placeholder="ROLE" value={roleInput[u.id] ?? ''} onChange={(e) => setRoleInput({ ...roleInput, [u.id]: e.target.value })} />
                      <button className="btn sm secondary" disabled={busy === `role${u.id}` || !(roleInput[u.id] ?? '').trim()} onClick={() => assignRole(u.id)}>+Role</button>
                      {(Array.isArray(u.roles) ? u.roles.length : (u.roles ?? '').split(',').filter(Boolean).length) > 0 && <button className="btn sm ghost" disabled={busy === `role${u.id}`} onClick={() => assignRole(u.id, true)}>−Role</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {users.length === 0 && <Empty>No users found.</Empty>}
        </div>
      )}

      {tab === 'approvals' && (
        <div>
          <Tabs tabs={ENTITIES.map((e) => ({ id: e as string, label: `${e} (${(pending[e] ?? []).length})` })) as { id: Tab; label: string }[]}
            active={entityTab as Tab} onChange={(t) => setEntityTab(t as Entity)} />
          <div className="card">
            {(pending[entityTab] ?? []).length === 0 && <Empty>No pending {entityTab}.</Empty>}
            {(pending[entityTab] ?? []).map((p) => (
              <div className="list-item" key={p.id}>
                <div className="who">
                  <div className="name">{p.business_name ?? p.name ?? p.display_name ?? `#${p.id}`}</div>
                  <div className="sub">ID {p.id} · {timeAgo(p.created_at)}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn sm" disabled={busy === `e${p.id}`} onClick={() => entityStatus(entityTab, p.id, 'ACTIVE')}>Approve</button>
                  <button className="btn sm danger" disabled={busy === `e${p.id}`} onClick={() => entityStatus(entityTab, p.id, 'REJECTED')}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="card">
          {reports.length === 0 && <Empty>No reports.</Empty>}
          {reports.map((r) => (
            <div className="list-item" key={r.id}>
              <div className="who">
                <div className="name">{r.target_type} #{r.target_id} — {r.reason}</div>
                <div className="sub">{r.details ?? ''} · reporter {r.reporter_id} · {timeAgo(r.created_at)}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                {r.status === 'OPEN' && (
                  <>
                    <button className="btn sm" disabled={busy === `r${r.id}`} onClick={() => resolveReport(r.id, 'RESOLVED')}>Resolve</button>
                    <button className="btn sm ghost" disabled={busy === `r${r.id}`} onClick={() => resolveReport(r.id, 'DISMISSED')}>Dismiss</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="card">
          {moderation.length === 0 && <Empty>Moderation queue is empty.</Empty>}
          {moderation.map((m) => (
            <div className="list-item" key={m.id}>
              <div className="who">
                <div className="name">{m.content_type} #{m.content_id}</div>
                <div className="sub">{m.reason ?? ''} · {timeAgo(m.created_at)}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn sm" disabled={busy === `m${m.id}`} onClick={() => reviewContent(m.id, 'APPROVED')}>Approve</button>
                <button className="btn sm danger" disabled={busy === `m${m.id}`} onClick={() => reviewContent(m.id, 'REJECTED')}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'miniapps' && (
        <div className="card">
          {miniapps.length === 0 && <Empty>No mini apps awaiting review.</Empty>}
          {miniapps.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who"><div className="name">{localizedName(a.name_bn, a.name)}</div><div className="sub">by developer {a.developer_id}</div></div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn sm" disabled={busy === `ma${a.id}`} onClick={() => miniAppReview(a.id, 'PUBLISHED')}>Publish</button>
                <button className="btn sm danger" disabled={busy === `ma${a.id}`} onClick={() => miniAppReview(a.id, 'REJECTED')}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'ads' && (
        <div className="card">
          {ads.length === 0 && <Empty>No ads awaiting review.</Empty>}
          {ads.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who"><div className="name">{a.title}</div><div className="sub">advertiser {a.advertiser_id}</div></div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn sm" disabled={busy === `ad${a.id}`} onClick={() => adReview(a.id, 'ACTIVE')}>Activate</button>
                <button className="btn sm danger" disabled={busy === `ad${a.id}`} onClick={() => adReview(a.id, 'REJECTED')}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'fraud' && fraud && (
        <div>
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 14 }}>
            <Stat label="Invalid payment callbacks" value={fraud.invalidCallbackCount} />
            <Stat label="Failed payments" value={fraud.failedPayments.count} />
            <Stat label="Failed volume" value={fmtBdt(fraud.failedPayments.totalBdt)} />
            <Stat label="Suspended users" value={fraud.suspendedUsers} />
            <Stat label="Pending verifications" value={fraud.pendingVerifications} />
            <Stat label="Open tickets" value={fraud.openTickets} />
          </div>
          <div className="card">
            <div className="section-title">Recent failed payments</div>
            {fraud.recentFailedPayments.length === 0 && <Empty>No failed payments.</Empty>}
            {fraud.recentFailedPayments.map((p) => (
              <div className="list-item" key={p.id}>
                <div className="who">
                  <div className="name">{p.paymentNumber ?? p.payment_number} — {fmtBdt(p.amountBdt ?? p.amount_bdt)}</div>
                  <div className="sub">{p.payer} · {timeAgo(p.createdAt ?? p.created_at)}</div>
                </div>
                <Badge tone="danger">{p.status}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'platform' && platform && (
        <div>
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 14 }}>
            <Stat label="Total users" value={platform.users.total} />
            <Stat label="New (7d)" value={platform.users.newLast7d} />
            <Stat label="Posts" value={platform.posts} />
            <Stat label="Orders / GMV" value={`${platform.orders.count} / ${fmtBdt(platform.orders.gmvBdt)}`} />
            <Stat label="Paid payments" value={`${platform.payments.paidCount} / ${fmtBdt(platform.payments.paidVolumeBdt)}`} />
            <Stat label="Completed rides" value={platform.completedRides} />
            <Stat label="Messages" value={platform.messages} />
          </div>
          <div className="card">
            <div className="section-title">Signups — last 30 days</div>
            {platform.signupsByDay.length === 0 && <Empty>No signups in period.</Empty>}
            {platform.signupsByDay.map((d) => (
              <div className="list-item" key={String(d.day)}>
                <div className="who"><div className="name">{new Date(d.day).toLocaleDateString('en-GB')}</div></div>
                <strong>{d.cnt}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div>
          <div className="card" style={{ marginBottom: 14, maxWidth: 640 }}>
            <div className="section-title">Set config</div>
            <div className="form-row">
              <Field label="Key"><input className="input" value={configForm.key} onChange={(e) => setConfigForm({ ...configForm, key: e.target.value })} placeholder="feature.flag_name" /></Field>
              <Field label="Value"><input className="input" value={configForm.value} onChange={(e) => setConfigForm({ ...configForm, value: e.target.value })} /></Field>
            </div>
            <Field label="Description (optional)"><input className="input" value={configForm.description} onChange={(e) => setConfigForm({ ...configForm, description: e.target.value })} /></Field>
            <button className="btn" style={{ marginTop: 8 }} disabled={busy === 'cfg' || !configForm.key.trim()} onClick={saveConfig}>Save</button>
          </div>
          <div className="card">
            {config.length === 0 && <Empty>No config entries.</Empty>}
            {config.map((c) => (
              <div className="list-item" key={c.key}>
                <div className="who">
                  <div className="name"><code>{c.key}</code></div>
                  <div className="sub">{c.description ?? ''} {c.updatedAt ? `· updated ${timeAgo(c.updatedAt)}` : ''}</div>
                </div>
                <code>{c.value}</code>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card">
          {audit.length === 0 && <Empty>No audit entries.</Empty>}
          {audit.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who">
                <div className="name">{a.action}</div>
                <div className="sub">{a.entity_type} #{a.entity_id} · actor {a.actor_id} · {timeAgo(a.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'banners' && <BannersPanel />}
    </div>
  );
}
