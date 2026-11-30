'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { Avatar, Badge, Empty, SignedImage } from '@/components/ui';
import { Icon } from '@/components/icons';
import { focalStyle } from '@/components/photo-editor';

interface VisitorProfile {
  id: number;
  username: string | null;
  display_name: string | null;
  first_name?: string | null;
  last_name?: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  cover_position?: string | null;
  avatar_position?: string | null;
  is_verified?: number;
  created_at?: string;
  custom_status?: string | null;
  city?: string | null;
  country?: string | null;
  website?: string | null;
  relationship_status?: string | null;
  profession?: string | null;
  education?: string | null;
  friends_count?: number;
  followers_count?: number;
  following_count?: number;
  professional_mode?: boolean;
  professional_category?: string | null;
  relationship?: 'self' | 'friend' | 'request_sent' | 'request_received' | 'following' | 'none';
  locked?: boolean;
  isBlocked?: boolean;
  is_online?: boolean;
  has_story?: boolean;
  story_unseen?: boolean;
}

const menuItem: CSSProperties = { width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' };

export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const username = decodeURIComponent(params?.username ?? '');

  const [p, setP] = useState<VisitorProfile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [posts, setPosts] = useState<any[] | null>(null);
  const [tab, setTab] = useState<'posts' | 'about' | 'photos'>('posts');

  useEffect(() => {
    if (!username) return;
    apiFetch<VisitorProfile>(`/users/by-username/${encodeURIComponent(username)}`)
      .then(setP)
      .catch((e) => setError(e instanceof Error ? e.message : 'Profile not found'));
  }, [username]);

  useEffect(() => {
    if (p && tab === 'posts' && posts === null) {
      apiFetch<any[]>(`/users/${p.id}/posts`).then(setPosts).catch(() => setPosts([]));
    }
  }, [p, tab, posts]);

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try { await fn(); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
    finally { setBusy(false); }
    // refresh relationship
    apiFetch<VisitorProfile>(`/users/by-username/${encodeURIComponent(username)}`).then(setP).catch(() => {});
    void done;
  }

  async function addFriend() {
    if (!p) return;
    await act(() => apiFetch('/friends/requests', { method: 'POST', body: JSON.stringify({ userId: p.id }) }), 'sent');
  }

  async function cancelRequest() {
    if (!p) return;
    const sent = await apiFetch<any[]>('/friends/requests/sent').catch(() => [] as any[]);
    const req = (sent ?? []).find((r) => Number(r.user_id) === p.id);
    if (!req) { setError('Request not found'); return; }
    await act(() => apiFetch(`/friends/requests/${req.id}`, { method: 'DELETE' }), 'cancelled');
  }

  async function respondRequest(action: 'accept' | 'decline') {
    if (!p) return;
    const pending = await apiFetch<any[]>('/friends/requests/pending').catch(() => [] as any[]);
    const req = (pending ?? []).find((r) => Number(r.user_id) === p.id);
    if (!req) { setError('Request not found'); return; }
    await act(() => apiFetch(`/friends/requests/${req.id}/respond`, { method: 'POST', body: JSON.stringify({ action }) }), action);
  }

  async function unfriend() {
    if (!p) return;
    if (!window.confirm(`Unfriend ${p.display_name || p.username}?`)) return;
    await act(() => apiFetch(`/friends/${p.id}`, { method: 'DELETE' }), 'removed');
  }

  async function toggleFollow() {
    if (!p) return;
    await act(() => apiFetch(`/users/${p.id}/follow`, { method: 'POST' }), 'toggled');
  }

  async function block() {
    if (!p) return;
    if (!window.confirm(`Block ${p.display_name || p.username}? They won't be able to see your profile or contact you.`)) return;
    await act(() => apiFetch('/friends/block', { method: 'POST', body: JSON.stringify({ userId: p.id }) }), 'blocked');
  }

  async function setList(list: string) {
    if (!p) return;
    await act(() => apiFetch(`/friends/list/${p.id}`, { method: 'PUT', body: JSON.stringify({ list }) }), list);
  }

  async function snooze() {
    if (!p) return;
    await act(() => apiFetch(`/friends/snooze/${p.id}`, { method: 'POST', body: JSON.stringify({ days: 30 }) }), 'snoozed');
  }

  async function restrict() {
    if (!p) return;
    await act(() => apiFetch(`/friends/restrict/${p.id}`, { method: 'POST' }), 'restricted');
  }

  async function report() {
    if (!p) return;
    const reason = window.prompt('Reason for reporting (spam, harassment, fake account, other):');
    if (!reason?.trim()) return;
    await act(() => apiFetch(`/friends/report/${p.id}`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) }), 'reported');
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
  }

  if (error && !p) return <div className="card"><Empty>{error}</Empty></div>;
  if (!p) return <div className="muted">Loading profile…</div>;

  if (p.locked) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 40 }}>
        <Avatar name={p.display_name || p.username} src={p.avatar_url} size="xl" />
        <h3 style={{ margin: '12px 0 4px' }}>{p.display_name || p.username}</h3>
        <div className="muted" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Icon name="lock" size={14} /> This profile is locked
        </div>
        <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>Only friends can view this profile.</p>
        <button className="btn secondary" style={{ marginTop: 12 }} onClick={() => router.back()}>Go back</button>
      </div>
    );
  }

  const rel = p.relationship ?? 'none';
  const isFriend = rel === 'friend';

  return (
    <div>
      <div className="topbar">
        <h2 style={{ margin: 0 }}>{p.display_name || p.username}</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn secondary" onClick={copyLink} title="Copy link"><Icon name="copy" size={14} className="inline-ic" /> Copy link</button>
          <span style={{ position: 'relative' }}>
            <button className="btn secondary" aria-label="More options" onClick={() => setMenu((v) => !v)}><Icon name="more" size={16} /></button>
            {menu && (
              <div className="card" style={{ position: 'absolute', right: 0, top: '110%', width: 200, padding: 6, zIndex: 30, boxShadow: 'var(--shadow-2)' }}>
                {isFriend && (<>
                  <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0', padding: '4px 8px', fontSize: 11, color: 'var(--muted)' }}>Friend list</div>
                  {[['FAVORITE', '★ Favorite'], ['CLOSE_FRIEND', 'Close friends'], ['ACQUAINTANCE', 'Acquaintances'], ['FRIEND', 'Remove from list']].map(([l, label]) => (
                    <button key={l} className="list-item" style={menuItem} onClick={() => { setMenu(false); setList(l); }}>
                      <Icon name="star" size={15} className="inline-ic" /> {label}
                    </button>
                  ))}
                  <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0', padding: '4px 8px', fontSize: 11, color: 'var(--muted)' }}>Feed controls</div>
                  <button className="list-item" style={menuItem} onClick={() => { setMenu(false); snooze(); }}>
                    <Icon name="clock" size={15} className="inline-ic" /> Snooze for 30 days
                  </button>
                  <button className="list-item" style={menuItem} onClick={() => { setMenu(false); restrict(); }}>
                    <Icon name="eyeoff" size={15} className="inline-ic" /> Restrict
                  </button>
                </>)}
                <button className="list-item" style={menuItem} onClick={() => { setMenu(false); report(); }}>
                  <Icon name="flag" size={15} className="inline-ic" /> Report profile
                </button>
                <button className="list-item" style={{ ...menuItem, color: 'var(--danger, #c0392b)' }} onClick={() => { setMenu(false); block(); }}>
                  <Icon name="lock" size={15} className="inline-ic" /> Block user
                </button>
              </div>
            )}
          </span>
        </div>
      </div>
      {error && <div className="muted" style={{ color: 'var(--danger, #c0392b)', marginBottom: 8 }}>{error}</div>}

      <div className="card" style={{ marginBottom: 16, padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative' }}>
          {p.cover_url
            ? <SignedImage media={p.cover_url} alt="cover" style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block', ...focalStyle(p.cover_position) }} />
            : <div style={{ height: 140, background: 'linear-gradient(120deg, var(--brand-light), #d8efe4)' }} />}
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', marginTop: -36, flexWrap: 'wrap' }}>
            <span style={{
              borderRadius: '50%', padding: 4, display: 'inline-block',
              background: p.has_story
                ? `conic-gradient(${p.story_unseen ? '#1877f2, #1877f2 70%, transparent 70%' : '#9aa0a6, #9aa0a6 70%, transparent 70%'})`
                : 'transparent',
            }}>
              <Avatar name={p.display_name || p.username} src={p.avatar_url} size="xl" ring />
            </span>
            <div className="grow" style={{ paddingBottom: 4, minWidth: 180 }}>
              <h3 style={{ margin: 0, fontSize: 'var(--fs-xl)', display: 'flex', alignItems: 'center', gap: 6 }}>
                {p.display_name || '—'}
                {!!p.is_verified && <Icon name="checkcircle" size={18} style={{ color: 'var(--brand)' }} />}
                {!!p.professional_mode && <Badge tone="ok">{p.professional_category || 'Professional'}</Badge>}
              </h3>
              <div className="muted">@{p.username}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', paddingBottom: 4, flexWrap: 'wrap' }}>
              {rel === 'friend' && <Badge tone="ok">Friends</Badge>}
              {rel === 'request_sent' && <Badge tone="warn">Request sent</Badge>}
              {rel === 'request_received' && <Badge tone="warn">Wants to be friends</Badge>}
              {rel === 'following' && <Badge tone="muted">Following</Badge>}

              {rel === 'none' && (
                <button className="btn" disabled={busy} onClick={addFriend}>
                  <Icon name="user" size={14} className="inline-ic" /> Add friend
                </button>
              )}
              {rel === 'request_sent' && (
                <button className="btn secondary" disabled={busy} onClick={cancelRequest}>Cancel request</button>
              )}
              {rel === 'request_received' && (
                <>
                  <button className="btn" disabled={busy} onClick={() => respondRequest('accept')}>Confirm</button>
                  <button className="btn secondary" disabled={busy} onClick={() => respondRequest('decline')}>Delete</button>
                </>
              )}
              {isFriend && (
                <button className="btn secondary" disabled={busy} onClick={unfriend}>Unfriend</button>
              )}
              {rel !== 'self' && (
                <button className="btn secondary" disabled={busy} onClick={toggleFollow}>
                  {rel === 'following' ? 'Unfollow' : 'Follow'}
                </button>
              )}
              {rel !== 'self' && (
                <button className="btn secondary" onClick={() => router.push('/chat')}>
                  <Icon name="chat" size={14} className="inline-ic" /> Message
                </button>
              )}
            </div>
          </div>
          {p.bio && <p style={{ marginTop: 12 }}>{p.bio}</p>}
          <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>
            {p.city ? `${p.city}${p.country ? `, ${p.country}` : ''} · ` : ''}
            {p.profession ? `${p.profession} · ` : ''}
            {p.relationship_status ? `${p.relationship_status} · ` : ''}
            {p.website ? <a href={p.website} target="_blank" rel="noreferrer" style={{ color: 'var(--brand-dark)' }}>{p.website}</a> : null}
            {p.created_at ? `Joined ${new Date(p.created_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' })}` : ''}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 13 }}><strong>{p.friends_count ?? '—'}</strong> Friends</span>
            <span className="muted" style={{ fontSize: 13 }}><strong>{p.followers_count ?? '—'}</strong> Followers</span>
            <span className="muted" style={{ fontSize: 13 }}><strong>{p.following_count ?? '—'}</strong> Following</span>
            {p.is_online != null && (
              <span className="muted" style={{ fontSize: 13 }}>{p.is_online ? '● Online' : '○ Offline'}</span>
            )}
          </div>
        </div>
      </div>

      <div className="tabs" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {([['posts', 'Posts'], ['about', 'About'], ['photos', 'Photos']] as const).map(([id, label]) => (
          <button key={id} className={tab === id ? 'btn sm' : 'btn sm secondary'} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'posts' && (
        <div className="card">
          {posts === null && <div className="muted">Loading posts…</div>}
          {posts?.length === 0 && <Empty>No posts to show.</Empty>}
          {posts?.map((post: any) => (
            <div className="list-item" key={post.id ?? post.post_id}>
              <div className="who">
                <div className="name">{post.text_content || post.text || '(media post)'}</div>
                <div className="sub">{post.created_at ? new Date(post.created_at).toLocaleDateString('en-GB') : ''} · {post.like_count ?? 0} likes · {post.comment_count ?? 0} comments</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'about' && (
        <div className="card">
          <div className="section-title">About</div>
          <div className="grid cols-2">
            {([
              ['Work', p.profession], ['Education', p.education], ['City', p.city],
              ['Relationship', p.relationship_status], ['Website', p.website],
            ] as const).map(([k, v]) => (
              <div key={k} className="list-item" style={{ padding: '8px 0' }}>
                <span className="muted" style={{ fontSize: 12 }}>{k}</span>
                <div style={{ fontSize: 14 }}>{v || '—'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'photos' && (
        <div className="card">
          <Empty>Photo albums are visible to the owner for now.</Empty>
        </div>
      )}
    </div>
  );
}
