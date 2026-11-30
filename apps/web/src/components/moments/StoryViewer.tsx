'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X, Heart, Send } from 'lucide-react';
import { signMedia, viewStory, reactToStory, resolveApiUrl, type Story } from '@/lib/moments';

const STORY_MS = 5000;

interface RawStory {
  id: number; user_id?: number; author_id?: number; media_id?: number | null;
  mediaId?: number | null; media_ids?: string | null; caption?: string | null; text?: string | null;
  created_at?: string; createdAt?: string; expires_at?: string; [k: string]: unknown;
}

interface Props {
  stories: Story[];
  startIndex: number;
  meId: number | null;
  onClose: () => void;
  onReact?: (storyId: number, reaction: string) => void;
}

export default function StoryViewer({ stories, startIndex, meId, onClose, onReact }: Props) {
  const [idx, setIdx] = useState(startIndex);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reaction, setReaction] = useState('');
  const [reply, setReply] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaErr, setMediaErr] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const story = stories[idx];

  const storyMediaId = story?.mediaId ?? (story as any)?.media_id ?? null;

  // load + sign media, mark viewed
  useEffect(() => {
    setMediaUrl(null); setMediaErr(false); setProgress(0); setReaction(''); setReply('');
    if (!story) return;
    if (meId) viewStory(story.id).catch(() => {});
    if (storyMediaId) {
      signMedia(storyMediaId).then((u) => { if (u) setMediaUrl(resolveApiUrl(u) ?? u); }).catch(() => setMediaErr(true));
    }
  }, [idx, story?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((d: number) => {
    setIdx((i) => Math.min(stories.length - 1, Math.max(0, i + d)));
  }, [stories.length]);

  // auto-progress
  useEffect(() => {
    if (paused || !story) return;
    const started = Date.now();
    timerRef.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / STORY_MS);
      setProgress(p);
      if (p >= 1) {
        if (idx >= stories.length - 1) onClose(); else go(1);
      }
    }, 50);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [idx, paused, story, stories.length, go, onClose]);

  const touchX = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    if (dx < -50) go(1);
    else if (dx > 50) go(-1);
    touchX.current = null;
  };

  // keyboard nav
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  const [rxErr, setRxErr] = useState('');
  const sendReaction = async (r: string) => {
    const prev = reaction;
    setReaction(r);
    setRxErr('');
    try { await reactToStory(story.id, r); onReact?.(story.id, r); }
    catch (e: any) { setReaction(prev); setRxErr(e?.message || 'Reaction failed'); }
  };

  if (!story) return null;
  const author = story.displayName || story.username || 'User';
  const avatarUrl = story.avatarUrl ? resolveApiUrl(story.avatarUrl) : null;

  return (
    <div className="overlay" style={{ zIndex: 300, background: '#000' }} onClick={onClose}>
      <div style={{ position: 'relative', width: 'min(420px, 100%)', height: 'min(85vh, 760px)', background: '#111', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}>
        {/* progress bars */}
        <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', gap: 4, zIndex: 2 }}>
          {stories.map((s, i) => (
            <div key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,.3)', overflow: 'hidden' }}>
              <div style={{ width: `${i < idx ? 100 : i === idx ? progress * 100 : 0}%`, height: '100%', background: '#fff', transition: 'width .05s linear' }} />
            </div>
          ))}
        </div>
        {/* header */}
        <div style={{ position: 'absolute', top: 20, left: 14, right: 14, display: 'flex', alignItems: 'center', gap: 10, zIndex: 2 }}>
          <div style={{ width: 34, height: 34, borderRadius: '50%', background: avatarUrl ? `url(${avatarUrl}) center/cover` : 'var(--bg-secondary)', flexShrink: 0 }} />
          <div style={{ color: '#fff', fontWeight: 600, fontSize: 14, flex: 1 }}>{author}</div>
          <button className="btn ghost" onClick={onClose} style={{ color: '#fff' }} aria-label="Close story"><X size={18} /></button>
        </div>
        {/* media / caption */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}
          onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
          onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
          {mediaErr ? (
            <div className="muted" style={{ color: '#fff' }}>Media unavailable</div>
          ) : mediaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          ) : (
            <div style={{ width: 36, height: 36, border: '3px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          )}
          {story.caption && (
            <div style={{ position: 'absolute', bottom: 70, left: 16, right: 16, color: '#fff', textAlign: 'center', fontSize: 15, textShadow: '0 1px 4px rgba(0,0,0,.6)' }}>{story.caption}</div>
          )}
        </div>
        {/* tap zones */}
        <button aria-label="Previous story" onClick={() => go(-1)} style={{ position: 'absolute', left: 0, top: 40, bottom: 80, width: '35%', background: 'transparent', border: 'none', cursor: 'pointer' }} />
        <button aria-label="Next story" onClick={() => go(1)} style={{ position: 'absolute', right: 0, top: 40, bottom: 80, width: '35%', background: 'transparent', border: 'none', cursor: 'pointer' }} />
        {/* reactions + reply */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '12px 14px', display: 'flex', gap: 8, alignItems: 'center', background: 'linear-gradient(transparent, rgba(0,0,0,.55))' }}>
          {['❤️', '😂', '😮', '😢'].map((e) => (
            <button key={e} onClick={() => sendReaction(e)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', opacity: reaction === e ? 1 : 0.75 }}>{e}</button>
          ))}
          <input value={reply} onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && reply.trim()) { sendReaction(`💬 ${reply.trim().slice(0, 60)}`); setReply(''); } }}
            placeholder="Reply…" style={{ flex: 1, padding: '8px 12px', borderRadius: 20, border: 'none', background: 'rgba(255,255,255,.15)', color: '#fff', fontSize: 14 }} />
          <button className="btn ghost" style={{ color: '#fff' }} aria-label="Send reply" onClick={() => { if (reply.trim()) { sendReaction(`💬 ${reply.trim().slice(0, 60)}`); setReply(''); } }}><Send size={16} /></button>
        </div>
        {rxErr && <div style={{ position: 'absolute', bottom: 64, left: 0, right: 0, textAlign: 'center', color: '#ffb4b4', fontSize: 12 }}>{rxErr}</div>}
      </div>
    </div>
  );
}
