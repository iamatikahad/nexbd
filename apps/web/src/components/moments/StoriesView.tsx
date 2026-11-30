'use client';

import { useEffect, useState } from 'react';
import { signMedia, type Story } from '@/lib/moments';

export default function StoriesView({ stories, onViewed }: { stories: Story[]; onViewed?: (id: number) => void }) {
  const [urls, setUrls] = useState<Record<number, string | null>>({});
  useEffect(() => {
    let live = true;
    stories.forEach((s) => {
      if (s.mediaId) {
        signMedia(s.mediaId).then((u) => { if (live) setUrls((m) => ({ ...m, [s.id]: u })); }).catch(() => {});
      } else {
        setUrls((m) => ({ ...m, [s.id]: null }));
      }
    });
    return () => { live = false; };
  }, [stories]);

  if (stories.length === 0) {
    return <div className="card muted" style={{ padding: 40, textAlign: 'center' }}>No stories</div>;
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 12 }}>
      {stories.map((s) => (
        <div key={s.id} className="card" style={{ overflow: 'hidden' }} onClick={() => onViewed?.(s.id)}>
          {s.mediaId && urls[s.id] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urls[s.id]!} alt="" style={{ width: '100%', aspectRatio: '9/16', objectFit: 'cover', display: 'block' }} />
          ) : (
            <div style={{ width: '100%', aspectRatio: '9/16', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="muted">
              {s.caption || 'Story'}
            </div>
          )}
          <div style={{ padding: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{s.displayName || s.username || 'User'}</div>
            {s.caption && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{s.caption}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
