'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { localizedName } from '@/lib/text';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, statusTone, timeAgo } from '@/components/ui';

interface MiniApp {
  id: number; name: string; name_bn?: string | null; description?: string | null; category?: string | null;
  version?: string; install_count?: number; rating_avg?: number | null; entry_url?: string;
  developer_username?: string; developer_name?: string; status?: string; permissions?: string | null;
  installed_at?: string;
}
interface AnalyticsRow { event_type: string; count: number }
interface Review { id: number; rating: number; review?: string; createdAt: string; username?: string; display_name?: string }

type Tab = 'directory' | 'installed' | 'favorites' | 'developer';

export default function MiniAppsPage() {
  const [tab, setTab] = useState<Tab>('directory');
  const [apps, setApps] = useState<MiniApp[]>([]);
  const [installed, setInstalled] = useState<MiniApp[]>([]);
  const [favorites, setFavorites] = useState<MiniApp[]>([]);
  const [favIds, setFavIds] = useState<Set<number>>(new Set());
  const [reviews, setReviews] = useState<Record<number, Review[]>>({});
  const [reviewForm, setReviewForm] = useState<Record<number, { rating: string; review: string }>>({});
  const [mine, setMine] = useState<MiniApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | string | null>(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', nameBn: '', description: '', category: '', entryUrl: '', version: '1.0.0' });
  const [analytics, setAnalytics] = useState<Record<number, AnalyticsRow[]>>({});

  const loadDirectory = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (category) params.set('category', category);
      setApps(await apiFetch<MiniApp[]>(`/miniapps?${params}`));
    } catch (e) { setError(e); }
  }, [q, category]);

  const loadMine = useCallback(async () => {
    try { setMine(await apiFetch<MiniApp[]>('/miniapps/mine')); } catch (e) { setError(e); }
  }, []);

  const loadInstalled = useCallback(async () => {
    try { setInstalled(await apiFetch<MiniApp[]>('/miniapps/installed')); } catch (e) { setError(e); }
  }, []);

  const loadFavorites = useCallback(async () => {
    try {
      const f = await apiFetch<MiniApp[]>('/miniapps/favorites/mine');
      setFavorites(f);
      setFavIds(new Set(f.map((a) => a.id)));
    } catch (e) { setError(e); }
  }, []);

  useEffect(() => {
    (async () => {
      try { await Promise.all([loadDirectory(), loadMine(), loadInstalled(), loadFavorites()]); }
      finally { setLoading(false); }
    })();
  }, [loadDirectory, loadMine, loadInstalled, loadFavorites]);

  function switchTab(t: Tab) {
    setTab(t);
    if (t === 'installed') loadInstalled();
    if (t === 'developer') loadMine();
    if (t === 'favorites') loadFavorites();
  }

  async function toggleFav(id: number) {
    setBusy(`f${id}`);
    try {
      await apiFetch(`/miniapps/${id}/favorite`, { method: 'POST' });
      await loadFavorites();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function showReviews(id: number) {
    try {
      const rows = await apiFetch<Review[]>(`/miniapps/${id}/reviews`);
      setReviews((m) => ({ ...m, [id]: rows }));
    } catch (e) { setError(e); }
  }

  async function submitReview(id: number) {
    const f = reviewForm[id] ?? { rating: '5', review: '' };
    const rating = Number(f.rating);
    if (!rating || rating < 0.5 || rating > 5) { setError(new Error('Rating must be 0.5–5.')); return; }
    setBusy(`r${id}`);
    try {
      await apiFetch(`/miniapps/${id}/reviews`, { method: 'POST', body: JSON.stringify({ rating, review: f.review || undefined }) });
      setReviewForm((m) => ({ ...m, [id]: { rating: '5', review: '' } }));
      await showReviews(id);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function install(id: number) {
    setBusy(id);
    try { await apiFetch(`/miniapps/${id}/install`, { method: 'POST' }); await loadDirectory(); await loadInstalled(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function createApp() {
    setBusy('create');
    try {
      await apiFetch('/miniapps', { method: 'POST', body: JSON.stringify(form) });
      setShowForm(false);
      setForm({ name: '', nameBn: '', description: '', category: '', entryUrl: '', version: '1.0.0' });
      await loadMine();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function submit(id: number) {
    setBusy(`sub${id}`);
    try { await apiFetch(`/miniapps/${id}/submit`, { method: 'POST' }); await loadMine(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function track(id: number) {
    try { await apiFetch(`/miniapps/${id}/events`, { method: 'POST', body: JSON.stringify({ eventType: 'OPEN' }) }); } catch { /* non-fatal */ }
  }

  async function showAnalytics(id: number) {
    try {
      const rows = await apiFetch<AnalyticsRow[]>(`/miniapps/${id}/analytics`);
      setAnalytics((m) => ({ ...m, [id]: rows }));
    } catch (e) { setError(e); }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Mini Apps"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'directory', label: 'Directory' },
        { id: 'installed', label: `Installed (${installed.length})` },
        { id: 'favorites', label: `Favorites (${favorites.length})` },
        { id: 'developer', label: 'Developer' },
      ]} active={tab} onChange={switchTab} />

      {tab === 'directory' && (
        <div className="card">
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="input" placeholder="Search mini apps…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadDirectory()} />
            <input className="input" placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadDirectory()} style={{ maxWidth: 160 }} />
            <button className="btn" onClick={loadDirectory}>Search</button>
          </div>
          {apps.length === 0 && <Empty>No published mini apps yet.</Empty>}
          {apps.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who">
                <div className="name">{localizedName(a.name_bn, a.name)} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>v{a.version}</span></div>
                <div className="sub">{a.description} · {a.category} · by @{a.developer_username} · {a.install_count ?? 0} installs</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {a.rating_avg != null && <Badge>{Number(a.rating_avg).toFixed(1)}★</Badge>}
                <button className="btn sm ghost" disabled={busy === `f${a.id}`} onClick={() => toggleFav(a.id)}>
                  {favIds.has(a.id) ? '★ Favorited' : '☆ Favorite'}
                </button>
                <button className="btn sm ghost" onClick={() => showReviews(a.id)}>Reviews</button>
                <a className="btn sm secondary" href={a.entry_url} target="_blank" rel="noreferrer" onClick={() => track(a.id)}>Open</a>
                <button className="btn sm" disabled={busy === a.id} onClick={() => install(a.id)}>Install</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'directory' && apps.length > 0 && Object.keys(reviews).length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          {Object.entries(reviews).map(([appId, rows]) => {
            const app = apps.find((a) => a.id === Number(appId));
            if (!app) return null;
            const f = reviewForm[app.id] ?? { rating: '5', review: '' };
            return (
              <div key={appId} style={{ marginBottom: 14 }}>
                <div className="section-title">Reviews — {app.name}</div>
                {rows.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No reviews yet.</div>}
                {rows.map((r) => (
                  <div className="list-item" key={r.id}>
                    <div className="who">
                      <div className="name">{r.rating}★ {r.display_name ?? r.username}</div>
                      {r.review && <div className="sub">{r.review}</div>}
                    </div>
                    <span className="muted" style={{ fontSize: 12 }}>{timeAgo(r.createdAt)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                  <select className="input" style={{ maxWidth: 90 }} value={f.rating}
                    onChange={(e) => setReviewForm({ ...reviewForm, [app.id]: { ...f, rating: e.target.value } })}>
                    {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => <option key={r} value={r}>{r}★</option>)}
                  </select>
                  <input className="input" style={{ flex: 1 }} placeholder="Write a review…" value={f.review}
                    onChange={(e) => setReviewForm({ ...reviewForm, [app.id]: { ...f, review: e.target.value } })} />
                  <button className="btn sm" disabled={busy === `r${app.id}`} onClick={() => submitReview(app.id)}>Submit</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'installed' && (
        <div className="card">
          {installed.length === 0 && <Empty>No installed mini apps.</Empty>}
          {installed.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who">
                <div className="name">{localizedName(a.name_bn, a.name)}</div>
                <div className="sub">Installed {timeAgo(a.installed_at)} · v{a.version}</div>
              </div>
              <a className="btn sm secondary" href={a.entry_url} target="_blank" rel="noreferrer" onClick={() => track(a.id)}>Open</a>
            </div>
          ))}
        </div>
      )}

      {tab === 'favorites' && (
        <div className="card">
          {favorites.length === 0 && <Empty>No favorite mini apps yet — tap ☆ Favorite in the directory.</Empty>}
          {favorites.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="who">
                <div className="name">{localizedName(a.name_bn, a.name)}</div>
                <div className="sub">Favorited {timeAgo((a as MiniApp & { favoritedAt?: string }).favoritedAt)} · v{a.version}</div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <a className="btn sm secondary" href={a.entry_url} target="_blank" rel="noreferrer" onClick={() => track(a.id)}>Open</a>
                <button className="btn sm ghost" disabled={busy === `f${a.id}`} onClick={() => toggleFav(a.id)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'developer' && (
        <div>
          <div style={{ marginBottom: 14 }}>
            <button className="btn" onClick={() => setShowForm(!showForm)}>{showForm ? 'Close' : '+ Register mini app'}</button>
          </div>
          {showForm && (
            <div className="card" style={{ marginBottom: 16, maxWidth: 640 }}>
              <div className="form-grid">
                <div className="form-row">
                  <Field label="Name (English) *"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                  <Field label="Name (বাংলা)"><input className="input" value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} /></Field>
                </div>
                <Field label="Description"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
                <div className="form-row">
                  <Field label="Category"><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Utilities, Shopping" /></Field>
                  <Field label="Version"><input className="input" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} /></Field>
                </div>
                <Field label="Entry URL *"><input className="input" value={form.entryUrl} onChange={(e) => setForm({ ...form, entryUrl: e.target.value })} placeholder="https://…" /></Field>
                <button className="btn" disabled={busy === 'create' || !form.name.trim() || !form.entryUrl.trim()} onClick={createApp}>Create (draft)</button>
              </div>
            </div>
          )}
          <div className="card">
            {mine.length === 0 && <Empty>No mini apps registered yet.</Empty>}
            {mine.map((a) => (
              <div className="card" key={a.id} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{localizedName(a.name_bn, a.name)}</strong> <span className="muted">v{a.version}</span>
                    <div className="muted" style={{ fontSize: 13 }}>{a.entry_url} · {a.install_count ?? 0} installs</div>
                  </div>
                  <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  {(a.status === 'DRAFT' || a.status === 'REJECTED') && (
                    <button className="btn sm" disabled={busy === `sub${a.id}`} onClick={() => submit(a.id)}>Submit for review</button>
                  )}
                  <button className="btn sm ghost" onClick={() => showAnalytics(a.id)}>Analytics</button>
                </div>
                {analytics[a.id] && (
                  <div style={{ marginTop: 8, fontSize: 13 }}>
                    {analytics[a.id].length === 0 ? <span className="muted">No events tracked yet.</span> :
                      analytics[a.id].map((r) => <div key={r.event_type} className="list-item"><span>{r.event_type}</span><strong>{r.count}</strong></div>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
