'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { signMedia, type Story } from '@/lib/moments';
import { PremiumIcon } from '@/components/premium-icons';

interface Props {
  stories: Story[];
  onCreateStory?: () => void;
}

function StoryThumb({ story }: { story: Story }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (story.mediaId) {
      signMedia(story.mediaId).then((u) => live && setSrc(u)).catch(() => {});
    }
    return () => { live = false; };
  }, [story.mediaId]);

  return (
    <Link href={`/moments?tab=stories&story=${story.id}`} style={{ textDecoration: 'none' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 72 }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%', padding: 3,
          background: 'linear-gradient(45deg,#3478D4,#8b5cf6)',
        }}>
          <div style={{
            width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden',
            background: src ? `url(${src}) center/cover` : 'var(--bg-secondary)',
            border: '2px solid var(--bg-card)',
          }} />
        </div>
        <span className="muted" style={{ fontSize: 11, maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {story.displayName || story.username || 'User'}
        </span>
      </div>
    </Link>
  );
}

export default function StoriesCarousel({ stories, onCreateStory }: Props) {
  return (
    <div className="card" style={{ padding: '16px', marginBottom: 16, overflowX: 'auto' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        {onCreateStory && (
          <button onClick={onCreateStory} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 72 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', border: '2px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              <PremiumIcon name="plus" size={24} />
            </div>
            <span className="muted" style={{ fontSize: 11 }}>Your story</span>
          </button>
        )}
        {stories.map((s) => <StoryThumb key={s.id} story={s} />)}
        {stories.length === 0 && !onCreateStory && (
          <span className="muted" style={{ fontSize: 13 }}>No stories yet</span>
        )}
      </div>
    </div>
  );
}
