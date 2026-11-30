'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { searchUsers, followUserToggle, resolveApiUrl, type SearchUser } from '@/lib/moments';

interface Props {
  meId?: number;
  excludeIds?: Set<number>;
}

export default function PeopleRail({ meId, excludeIds }: Props) {
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [following, setFollowing] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    searchUsers('', 12)
      .then((rows) => {
        if (!live) return;
        const list = (Array.isArray(rows) ? rows : [])
          .filter((u) => u.id !== meId && !excludeIds?.has(u.id))
          .slice(0, 8);
        setUsers(list);
      })
      .catch((e: any) => live && setError(e?.message || 'Failed to load people'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [meId]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (u: SearchUser) => {
    if (busy === u.id) return;
    setBusy(u.id);
    const was = following.has(u.id);
    setFollowing((prev) => { const n = new Set(prev); was ? n.delete(u.id) : n.add(u.id); return n; });
    try {
      const r = await followUserToggle(u.id) as any;
      const now = r?.following ?? !was;
      setFollowing((prev) => { const n = new Set(prev); now ? n.add(u.id) : n.delete(u.id); return n; });
    } catch {
      setFollowing((prev) => { const n = new Set(prev); was ? n.add(u.id) : n.delete(u.id); return n; });
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <div className="card" style={{ padding: 16 }}><div className="muted" style={{ fontSize: 13 }}>Finding people…</div></div>;
  if (error) return <div className="card" style={{ padding: 16 }}><div className="muted" style={{ fontSize: 13 }}>{error}</div></div>;
  if (users.length === 0) return null;

  return (
    <div className="card" style={{ padding: 16, marginBottom: 16 }}>
      <div style={{ fontWeight: 600, marginBottom: 10 }}>People you may know</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {users.map((u) => {
          const avatar = u.avatar_url ? resolveApiUrl(u.avatar_url) : null;
          const name = u.display_name || u.username || `User ${u.id}`;
          const isFollowing = following.has(u.id);
          return (
            <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Link href={u.username ? `/u/${u.username}` : '/profile'} style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0, background: avatar ? `url(${avatar}) center/cover` : 'var(--brand)' }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                  {u.username && <div className="muted" style={{ fontSize: 11 }}>@{u.username}</div>}
                </div>
              </Link>
              <button className="btn" style={{ padding: '4px 10px', fontSize: 12, flexShrink: 0 }} disabled={busy === u.id} onClick={() => toggle(u)}>
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
