'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Spinner, Tabs } from '@/components/ui';

interface Notification {
  id: number; type: string; title: string; body?: string; link?: string | null;
  isRead: number; createdAt: string;
}

const PREF_LABELS: Record<string, string> = {
  chat: 'Chat & messages',
  social: 'Social activity',
  payments: 'Payments & wallet',
  promotions: 'Promotions',
  security: 'Security alerts',
};

type Tab = 'all' | 'unread' | 'prefs';

export default function NotificationsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('all');
  const [items, setItems] = useState<Notification[]>([]);
  const [prefs, setPrefs] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (unreadOnly = false) => {
    try {
      const list = await apiFetch<Notification[]>(`/notifications?unreadOnly=${unreadOnly}&limit=100`);
      setItems(list);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function openPrefs() {
    try { setPrefs(await apiFetch<Record<string, number>>('/notifications/preferences')); }
    catch (e) { setError(e); }
  }

  async function markRead(n: Notification) {
    if (n.isRead) return;
    try {
      await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
      setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, isRead: 1 } : x)));
    } catch (e) { setError(e); }
  }

  async function markAll() {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      setItems((xs) => xs.map((x) => ({ ...x, isRead: 1 })));
    } catch (e) { setError(e); }
  }

  async function togglePref(key: string) {
    const next = { ...prefs, [key]: prefs[key] ? 0 : 1 };
    setPrefs(next);
    try { await apiFetch('/notifications/preferences', { method: 'PUT', body: JSON.stringify(next) }); }
    catch (e) { setError(e); }
  }

  const shown = tab === 'unread' ? items.filter((n) => !n.isRead) : items;

  return (
    <div>
      <PageHeader title={"Notifications"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'all', label: 'All' },
        { id: 'unread', label: `Unread (${items.filter((n) => !n.isRead).length})` },
        { id: 'prefs', label: 'Preferences' },
      ]} active={tab} onChange={(t) => { setTab(t); if (t === 'prefs') openPrefs(); else load(t === 'unread'); }} />

      {tab !== 'prefs' && (
        <div className="card">
          {loading && <Spinner />}
          {!loading && shown.length === 0 && <Empty>{tab === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}</Empty>}
          {shown.map((n) => (
            <div className="list-item" key={n.id} style={{ cursor: 'pointer', opacity: n.isRead ? 0.65 : 1 }}
              onClick={() => { markRead(n); if (n.link) router.push(n.link); }}>
              <div className="who">
                <div className="name">{n.title}</div>
                {n.body && <div className="sub">{n.body}</div>}
                <div className="sub">{n.type} · {new Date(n.createdAt).toLocaleString('en-GB')}</div>
              </div>
              {!n.isRead && <Badge>NEW</Badge>}
            </div>
          ))}
          {items.some((n) => !n.isRead) && (
            <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={markAll}>Mark all read</button>
          )}
        </div>
      )}

      {tab === 'prefs' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <div className="section-title">Notification preferences</div>
          {Object.entries(PREF_LABELS).map(([key, label]) => (
            <label key={key} className="check-row" style={{ justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
              <span>
                <span style={{ display: 'block', fontWeight: 600 }}>{label}</span>
                <span className="muted tiny">{key}</span>
              </span>
              <input type="checkbox" className="switch" checked={!!prefs[key]} onChange={() => togglePref(key)} />
            </label>
          ))}
          <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
            Preferences gate in-app notification creation. Push delivery requires a push provider (not configured).
          </p>
        </div>
      )}
    </div>
  );
}
