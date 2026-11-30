'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { PageHeader, ErrorBox } from '@/components/ui';
import { Bell, MessageCircle, CreditCard, Gift, ShieldCheck, AtSign, Heart, UserPlus } from 'lucide-react';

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

const TYPE_ICON: Record<string, any> = {
  chat: MessageCircle, social: Heart, payment: CreditCard, payments: CreditCard,
  promotion: Gift, promotions: Gift, security: ShieldCheck, mention: AtSign,
  follow: UserPlus, friend: UserPlus,
};
const TYPE_COLOR: Record<string, string> = {
  chat: '#0A84FF', social: '#FF375F', payment: '#30D158', payments: '#30D158',
  promotion: '#FF9500', promotions: '#FF9500', security: '#5856D6',
  mention: '#AF52DE', follow: '#32ADE6', friend: '#32ADE6',
};

function relTime(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

type Tab = 'all' | 'unread' | 'prefs';

export default function NotificationsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('all');
  const [items, setItems] = useState<Notification[]>([]);
  const [prefs, setPrefs] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (unreadOnly = false) => {
    setLoading(true); setError(null);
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
  const unreadCount = items.filter((n) => !n.isRead).length;

  // group by day
  const groups = useMemo(() => {
    const map = new Map<string, Notification[]>();
    for (const n of shown) {
      const d = new Date(n.createdAt).toDateString();
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(n);
    }
    return [...map.entries()];
  }, [shown]);

  const dayLabel = (d: string) => {
    const today = new Date().toDateString();
    const yest = new Date(Date.now() - 864e5).toDateString();
    return d === today ? 'Today' : d === yest ? 'Yesterday' : new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  };

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <PageHeader title="Notifications" sub={`${unreadCount} unread`} />
      <ErrorBox error={error} />

      <div className="tabs" style={{ marginBottom: 16 }}>
        {([['all', 'All'], ['unread', `Unread (${unreadCount})`], ['prefs', 'Preferences']] as [Tab, string][]).map(([id, label]) => (
          <button key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => { setTab(id); if (id === 'prefs') openPrefs(); else load(id === 'unread'); }}>{label}</button>
        ))}
      </div>

      {tab !== 'prefs' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {loading && (
            <div style={{ padding: 8 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} style={{ display: 'flex', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
                  <div className="skeleton" style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div className="skeleton" style={{ height: 13, width: '55%', marginBottom: 8 }} />
                    <div className="skeleton" style={{ height: 11, width: '85%' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {!loading && shown.length === 0 && (
            <div style={{ padding: '56px 24px', textAlign: 'center' }}>
              <Bell size={40} style={{ color: 'var(--muted)', opacity: 0.4, marginBottom: 12 }} />
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{tab === 'unread' ? "You're all caught up" : 'No notifications yet'}</div>
              <div className="muted" style={{ fontSize: 13 }}>{tab === 'unread' ? 'New notifications will appear here.' : 'When something happens, it will show up here.'}</div>
            </div>
          )}
          {!loading && groups.map(([day, list]) => (
            <div key={day}>
              <div style={{ padding: '10px 16px 4px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--muted)' }}>{dayLabel(day)}</div>
              {list.map((n) => {
                const Icon = TYPE_ICON[n.type] || Bell;
                const color = TYPE_COLOR[n.type] || '#8E8E93';
                return (
                  <div key={n.id}
                    onClick={() => { markRead(n); if (n.link) router.push(n.link); }}
                    style={{
                      display: 'flex', gap: 12, padding: '13px 16px', cursor: 'pointer',
                      borderBottom: '1px solid var(--border)', alignItems: 'flex-start',
                      background: n.isRead ? 'transparent' : 'var(--bg-secondary)',
                      borderLeft: n.isRead ? '3px solid transparent' : `3px solid ${color}`,
                    }}>
                    <div style={{ width: 40, height: 40, borderRadius: '50%', background: `${color}1A`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color }}>
                      <Icon size={18} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ fontWeight: n.isRead ? 500 : 700, fontSize: 14, color: 'var(--text)' }}>{n.title}</div>
                        {!n.isRead && <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0, marginTop: 5 }} />}
                      </div>
                      {n.body && <div className="muted" style={{ fontSize: 13, marginTop: 2, lineHeight: 1.4 }}>{n.body}</div>}
                      <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>{n.type} · {relTime(n.createdAt)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {items.some((n) => !n.isRead) && (
            <div style={{ padding: '12px 16px', textAlign: 'center', borderTop: '1px solid var(--border)' }}>
              <button className="btn ghost sm" onClick={markAll}>Mark all as read</button>
            </div>
          )}
        </div>
      )}

      {tab === 'prefs' && (
        <div className="card" style={{ maxWidth: 520 }}>
          <div className="section-title">Notification preferences</div>
          <p className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Choose which notification types you want to receive in-app.</p>
          {Object.entries(PREF_LABELS).map(([key, label]) => (
            <label key={key} className="check-row" style={{ justifyContent: 'space-between', padding: '13px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>{label}</span>
              <input type="checkbox" className="switch" checked={!!prefs[key]} onChange={() => togglePref(key)} />
            </label>
          ))}
          <p className="muted" style={{ fontSize: 12, marginTop: 14, lineHeight: 1.5 }}>
            Preferences gate in-app notification creation. Push delivery requires a push provider (not configured).
          </p>
        </div>
      )}
    </div>
  );
}
