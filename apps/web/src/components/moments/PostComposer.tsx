'use client';

import { useEffect, useRef, useState } from 'react';
import { createPost, uploadMedia, signMedia } from '@/lib/moments';

function useSignedMedia(url?: string | null) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url) { setSrc(null); return; }
    const m = url.match(/\/api\/media\/(\d+)\//);
    if (!m) { setSrc(url); return; }
    let live = true;
    signMedia(parseInt(m[1], 10)).then((u) => { if (live) setSrc(u ?? url); }).catch(() => { if (live) setSrc(url); });
    return () => { live = false; };
  }, [url]);
  return src;
}

interface Props {
  user: { displayName?: string; avatarUrl?: string } | null;
  onPostCreated: () => void;
}

export default function PostComposer({ user, onPostCreated }: Props) {
  const avatarSrc = useSignedMedia(user?.avatarUrl);
  const [text, setText] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'FRIENDS' | 'PRIVATE'>('PUBLIC');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).slice(0, 10 - files.length);
    setFiles((f) => [...f, ...picked]);
    picked.forEach((f) => {
      const r = new FileReader();
      r.onloadend = () => setPreviews((p) => [...p, r.result as string]);
      r.readAsDataURL(f);
    });
    e.target.value = '';
  };

  const removeAt = (i: number) => {
    setFiles((f) => f.filter((_, x) => x !== i));
    setPreviews((p) => p.filter((_, x) => x !== i));
  };

  const submit = async () => {
    if (!text.trim() && files.length === 0) return;
    setPosting(true);
    setError('');
    try {
      const mediaIds: number[] = [];
      for (const f of files) {
        const up = await uploadMedia(f, 'POST');
        mediaIds.push(up.id);
      }
      await createPost(text.trim(), mediaIds, visibility);
      setText('');
      setFiles([]);
      setPreviews([]);
      onPostCreated();
    } catch (err: any) {
      setError(err?.message || 'Failed to create post');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="card" style={{ padding: 16, marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
        <div style={{
          width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
          background: avatarSrc ? `url(${avatarSrc}) center/cover` : 'var(--brand)',
        }} />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's on your mind?"
          rows={2}
          style={{ flex: 1, border: 'none', resize: 'none', fontFamily: 'inherit', fontSize: 15, background: 'transparent', color: 'var(--text)' }}
        />
      </div>

      {previews.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {previews.map((src, i) => (
            <div key={i} style={{ position: 'relative' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8 }} />
              <button onClick={() => removeAt(i)} style={{ position: 'absolute', top: -6, right: -6, borderRadius: '50%', border: 'none', background: 'var(--error, #DC2626)', color: '#fff', width: 20, height: 20, cursor: 'pointer', fontSize: 12 }}>×</button>
            </div>
          ))}
        </div>
      )}

      {error && <div className="alert error" style={{ marginBottom: 8 }}>{error}</div>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={onPick} />
        <button className="btn ghost" onClick={() => fileRef.current?.click()} type="button">Photo/Video</button>
        <select className="input" style={{ width: 'auto', padding: '6px 8px', fontSize: 13 }} value={visibility} onChange={(e) => setVisibility(e.target.value as any)}>
          <option value="PUBLIC">Public</option>
          <option value="FRIENDS">Friends</option>
          <option value="PRIVATE">Only me</option>
        </select>
        <div style={{ flex: 1 }} />
        <button className="btn" onClick={submit} disabled={posting || (!text.trim() && files.length === 0)}>
          {posting ? 'Posting…' : 'Post'}
        </button>
      </div>
    </div>
  );
}
