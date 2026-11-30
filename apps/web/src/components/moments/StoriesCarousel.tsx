'use client';

import { useEffect, useState } from 'react';
import { signMedia, type Story } from '@/lib/moments';

interface Props {
  stories: Story[];
  onCreateStory?: () => void;
  onOpenStory?: (index: number) => void;
}

function StoryThumb({ story, onClick }: { story: Story; onClick?: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (story.mediaId) {
      signMedia(story.mediaId).then((u) => live && setSrc(u)).catch(() => {});
    }
    return () => { live = false; };
  }, [story.mediaId]);

  return (
    <button onClick={onClick} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'none' }}>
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
    </button>
  );
}

export default function StoriesCarousel({ stories, onCreateStory, onOpenStory }: Props) {
  return (
    <div className="card" style={{ padding: '16px', marginBottom: 16, overflowX: 'auto' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        {onCreateStory && (
          <button onClick={onCreateStory} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 72 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', border: '2px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
            </div>
            <span className="muted" style={{ fontSize: 11 }}>Your story</span>
          </button>
        )}
        {stories.map((s, i) => <StoryThumb key={s.id} story={s} onClick={onOpenStory ? () => onOpenStory(i) : undefined} />)}
        {stories.length === 0 && !onCreateStory && (
          <span className="muted" style={{ fontSize: 13 }}>No stories yet</span>
        )}
      </div>
    </div>
  );
}
