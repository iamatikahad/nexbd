'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchComments, deleteCommentById, uploadMedia, createPost, type Post, type Story, type RawComment } from '@/lib/moments';

type Sub = 'content' | 'analytics' | 'comments';

interface Props {
  myPosts: Post[];
  stories: Story[];
  archivedPosts: Post[];
  userId?: number;
  onChanged: () => void;
  onCreatePost: () => void;
  onCreateStory: () => void;
}

interface CommentItem extends RawComment {
  postId: number;
  postText: string;
}
type CommentRow = CommentItem & { authorName?: string; authorUsername?: string; authorId?: number };

const SUBS: { id: Sub; label: string }[] = [
  { id: 'content', label: 'My Content' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'comments', label: 'Comments' },
];

export default function CreatorStudio({ myPosts, stories, archivedPosts, userId, onChanged, onCreatePost, onCreateStory }: Props) {
  const [sub, setSub] = useState<Sub>('content');
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [commentsErr, setCommentsErr] = useState('');
  const [setupMsg, setSetupMsg] = useState('');
  const [showStats, setShowStats] = useState(false);
  const [videoModal, setVideoModal] = useState(false);
  const [vFile, setVFile] = useState<File | null>(null);
  const [vTitle, setVTitle] = useState('');
  const [vBusy, setVBusy] = useState(false);
  const [vErr, setVErr] = useState('');
  const [podModal, setPodModal] = useState(false);
  const [pFile, setPFile] = useState<File | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pBusy, setPBusy] = useState(false);
  const [pErr, setPErr] = useState('');
  const [recState, setRecState] = useState<'idle' | 'recording' | 'done'>('idle');
  const [recSecs, setRecSecs] = useState(0);
  const [liveModal, setLiveModal] = useState(false);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveErr, setLiveErr] = useState('');
  const [camState, setCamState] = useState<'idle' | 'checking' | 'ready' | 'denied'>('idle');
  const videoRef = useRef<HTMLVideoElement>(null);
  // attach camera stream once the preview element is mounted
  useEffect(() => {
    if (camState === 'ready' && videoRef.current && recRef.current.stream) {
      videoRef.current.srcObject = recRef.current.stream;
    }
  }, [camState]);
  const recRef = useRef<{ mr: MediaRecorder | null; chunks: Blob[]; stream: MediaStream | null; timer: any }>({ mr: null, chunks: [], stream: null, timer: null });

  const totals = useMemo(() => ({
    content: myPosts.length + stories.length,
    likes: myPosts.reduce((s, p) => s + p.likeCount, 0),
    comments: myPosts.reduce((s, p) => s + p.commentCount, 0),
    shares: myPosts.reduce((s, p) => s + p.shareCount, 0),
  }), [myPosts, stories]);

  // centralized comments across own posts (latest 10 posts)
  useEffect(() => {
    if (sub !== 'comments' || comments !== null) return;
    let live = true;
    (async () => {
      try {
        const lists = await Promise.all(myPosts.slice(0, 10).map((p) =>
          fetchComments(p.id).then((cs) => cs.map((c) => ({ ...c, postId: p.id, postText: p.text.slice(0, 60), authorName: c.display_name, authorUsername: c.username, authorId: c.user_id }))).catch(() => [] as CommentItem[])
        ));
        if (live) setComments(lists.flat().sort((a, b) => (b.id ?? 0) - (a.id ?? 0)).slice(0, 50));
      } catch (e: any) {
        if (live) setCommentsErr(e?.message || 'Failed to load comments');
      }
    })();
    return () => { live = false; };
  }, [sub, comments, myPosts]);

  const stopRec = () => {
    const r = recRef.current;
    if (r.timer) clearInterval(r.timer);
    if (r.mr && r.mr.state !== 'inactive') r.mr.stop();
    r.stream?.getTracks().forEach((t) => t.stop());
  };

  const delComment = async (id: number) => {
    if (!confirm('Delete this comment?')) return;
    try { await deleteCommentById(id); setComments((cs) => cs?.filter((c) => c.id !== id) ?? null); onChanged(); }
    catch (e: any) { alert(e?.message || 'Delete failed'); }
  };


  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Creator Studio</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Manage your content, track performance, and engage with your audience.</div>
        </div>
        <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
          <button className="btn" onClick={onCreatePost}>+ Create Content</button>
          <button className="btn ghost" aria-label="More actions" onClick={() => setShowStats((v) => !v)} style={{ padding: '8px 12px' }}>⋯</button>
          {showStats && (
            <div style={{ position: 'absolute', right: 0, top: '110%', zIndex: 20, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, padding: 14, boxShadow: 'var(--shadow-lg)', width: 320 }}>
              <div className="grid cols-3" style={{ gap: 10 }}>
                {[
                  { label: 'Content', value: String(totals.content) },
                  { label: 'Engagement', value: String(totals.likes + totals.comments + totals.shares) },
                  { label: 'Views/Live', value: '—' },
                ].map((m) => (
                  <div key={m.label} className="card" style={{ padding: '12px 10px', textAlign: 'center' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>{m.label}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{m.value}</div>
                  </div>
                ))}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
                {totals.likes} likes · {totals.comments} comments · {totals.shares} shares across {myPosts.length} posts + {stories.length} stories. Views & live pending backend tracking.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sub tabs */}
      <div className="tabs">
        {SUBS.map((s) => (
          <button key={s.id} className={`tab${sub === s.id ? ' active' : ''}`} onClick={() => setSub(s.id)}>{s.label}</button>
        ))}
      </div>

      {sub === 'content' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Quick-create icon row */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 28, padding: '8px 0 4px' }}>
            {([
              { key: 'video', label: 'Upload Video', grad: 'linear-gradient(135deg,#5856D6,#3F3DC8)', svg: <><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></>, action: () => setVideoModal(true) },
              { key: 'podcast', label: 'Create Podcast', grad: 'linear-gradient(135deg,#FF9500,#CC7700)', svg: <><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></>, action: () => { setPErr(''); setRecState('idle'); setRecSecs(0); setPodModal(true); } },
              { key: 'live', label: 'Go Live', grad: 'linear-gradient(135deg,#FF375F,#D62B4F)', svg: <><path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/></>, action: () => { setLiveErr(''); setLiveTitle(''); setCamState('idle'); setLiveModal(true); } },
            ] as const).map((it) => (
              <button key={it.key} onClick={it.action} title={it.label} aria-label={it.label}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                <span style={{ width: 56, height: 56, borderRadius: 18, background: it.grad, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff', boxShadow: '0 6px 18px rgba(0,0,0,.18)', transition: 'transform .15s' }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'scale(1.06)'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = ''; }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{it.svg}</svg>
                </span>
                <span className="muted" style={{ fontSize: 11, fontWeight: 600 }}>{it.label}</span>
              </button>
            ))}
          </div>
          {setupMsg && <div className="alert" style={{ fontSize: 13 }}>{setupMsg} <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => setSetupMsg('')}>OK</button></div>}
        </div>
      )}

      {/* Video upload modal — real uploadMedia + createPost */}
      {videoModal && (
        <div className="overlay" onClick={() => !vBusy && setVideoModal(false)}>
          <div className="card" style={{ width: 'min(480px, 92vw)', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ background: 'linear-gradient(135deg,#5856D6,#3F3DC8)', padding: '20px 24px', color: '#fff', display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ width: 42, height: 42, borderRadius: 13, background: 'rgba(255,255,255,.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>
              </span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>Upload Video</div>
                <div style={{ fontSize: 12, opacity: .85 }}>Publishes as a video post · MP4 / WebM / MOV</div>
              </div>
              <button onClick={() => !vBusy && setVideoModal(false)} aria-label="Close" style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20, opacity: .8 }}>×</button>
            </div>
            <div style={{ padding: 22 }}>
              {/* dropzone */}
              <label style={{
                display: 'block', border: `2px dashed ${vFile ? '#5856D6' : 'var(--border)'}`, borderRadius: 14,
                padding: vFile ? 0 : '28px 16px', textAlign: 'center', cursor: 'pointer', background: vFile ? 'var(--bg-secondary)' : 'transparent',
                transition: 'border-color .15s', overflow: 'hidden', position: 'relative',
              }}>
                <input type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => { setVFile(e.target.files?.[0] ?? null); setVErr(''); }} />
                {vFile ? (
                  <video src={URL.createObjectURL(vFile)} muted playsInline style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block', borderRadius: 10 }} />
                ) : (
                  <>
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--muted)', marginBottom: 8 }}><path d="M12 16V4m0 0 4 4m-4-4-4 4"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Tap to choose a video</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>or drag & drop onto this area</div>
                  </>
                )}
              </label>
              {vFile && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: 12 }}>
                  <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>{vFile.name}</span>
                  <span className="muted">{(vFile.size / 1048576).toFixed(1)} MB</span>
                </div>
              )}
              <input className="input" style={{ marginTop: 12 }} placeholder="Title / caption (optional)" value={vTitle} onChange={(e) => setVTitle(e.target.value)} />
              {vErr && <div className="alert error" style={{ marginTop: 10, fontSize: 13 }}>{vErr}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
                <button className="btn ghost" disabled={vBusy} onClick={() => setVideoModal(false)}>Cancel</button>
                <button className="btn primary" disabled={vBusy || !vFile} onClick={async () => {
                  if (!vFile) return;
                  setVBusy(true); setVErr('');
                  try {
                    const m = await uploadMedia(vFile, 'POST');
                    await createPost(vTitle.trim(), [m.id], 'PUBLIC');
                    setVideoModal(false); setVFile(null); setVTitle(''); onChanged();
                  } catch (e: any) { setVErr(e?.message || 'Upload failed'); }
                  finally { setVBusy(false); }
                }}>{vBusy ? 'Uploading…' : 'Publish'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Podcast modal — real audio upload / mic record → post */}
      {podModal && (
        <div className="overlay" onClick={() => !pBusy && setPodModal(false)}>
          <div className="card" style={{ width: 'min(480px, 92vw)', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ background: 'linear-gradient(135deg,#FF9500,#CC7700)', padding: '20px 24px', color: '#fff', display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ width: 42, height: 42, borderRadius: 13, background: 'rgba(255,255,255,.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
              </span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>Create Podcast</div>
                <div style={{ fontSize: 12, opacity: .85 }}>Record or upload audio — publishes as a post</div>
              </div>
              <button onClick={() => { if (!pBusy) { stopRec(); setPodModal(false); } }} aria-label="Close" style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20, opacity: .8 }}>×</button>
            </div>
            <div style={{ padding: 22 }}>
              {/* record / upload */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <button className={`btn ${recState === 'recording' ? 'primary' : 'ghost'}`} style={{ flex: 1 }} disabled={pBusy}
                  onClick={async () => {
                    if (recState === 'recording') { stopRec(); return; }
                    if (recState === 'done') { setRecState('idle'); setPFile(null); setRecSecs(0); return; }
                    try {
                      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                      const mr = new MediaRecorder(stream);
                      recRef.current = { mr, chunks: [], stream, timer: null };
                      mr.ondataavailable = (e) => recRef.current.chunks.push(e.data);
                      mr.onstop = () => {
                        const blob = new Blob(recRef.current.chunks, { type: mr.mimeType || 'audio/webm' });
                        setPFile(new File([blob], `podcast-${Date.now()}.webm`, { type: blob.type }));
                        setRecState('done');
                        stream.getTracks().forEach((t) => t.stop());
                      };
                      mr.start();
                      setRecState('recording'); setRecSecs(0);
                      recRef.current.timer = setInterval(() => setRecSecs((s) => s + 1), 1000);
                    } catch { setPErr('Microphone access denied'); }
                  }}>
                  {recState === 'recording' ? `■ Stop (${Math.floor(recSecs / 60)}:${String(recSecs % 60).padStart(2, '0')})` : recState === 'done' ? '↺ Re-record' : '● Record'}
                </button>
                <label className="btn ghost" style={{ flex: 1, textAlign: 'center', cursor: 'pointer', margin: 0 }}>
                  <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPFile(f); setRecState('idle'); stopRec(); } setPErr(''); }} />
                  ⬆ Upload audio
                </label>
              </div>
              {pFile && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'var(--bg-secondary)', borderRadius: 10, fontSize: 12, marginBottom: 12 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '75%' }}>{pFile.name}</span>
                  <audio controls src={URL.createObjectURL(pFile)} style={{ height: 30, maxWidth: '45%' }} />
                </div>
              )}
              <input className="input" placeholder="Episode title *" value={pTitle} onChange={(e) => setPTitle(e.target.value)} />
              <input className="input" style={{ marginTop: 10 }} placeholder="Description (optional)" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
              {pErr && <div className="alert error" style={{ marginTop: 10, fontSize: 13 }}>{pErr}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
                <button className="btn ghost" disabled={pBusy} onClick={() => { stopRec(); setPodModal(false); }}>Cancel</button>
                <button className="btn primary" disabled={pBusy || !pFile || !pTitle.trim()} onClick={async () => {
                  if (!pFile) return;
                  setPBusy(true); setPErr('');
                  try {
                    const m = await uploadMedia(pFile, 'POST');
                    await createPost(`${pTitle.trim()}${pDesc.trim() ? `\n\n${pDesc.trim()}` : ''}`, [m.id], 'PUBLIC');
                    setPodModal(false); setPFile(null); setPTitle(''); setPDesc(''); onChanged();
                  } catch (e: any) { setPErr(e?.message || 'Publish failed'); }
                  finally { setPBusy(false); }
                }}>{pBusy ? 'Publishing…' : 'Publish'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Go Live modal — real camera/mic check + preview; broadcast gated on LiveKit */}
      {liveModal && (
        <div className="overlay" onClick={() => { recRef.current.stream?.getTracks().forEach((t) => t.stop()); setLiveModal(false); }}>
          <div className="card" style={{ width: 'min(480px, 92vw)', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ background: 'linear-gradient(135deg,#FF375F,#D62B4F)', padding: '20px 24px', color: '#fff', display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ width: 42, height: 42, borderRadius: 13, background: 'rgba(255,255,255,.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>
              </span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>Go Live</div>
                <div style={{ fontSize: 12, opacity: .85 }}>Camera & mic check, then broadcast</div>
              </div>
              <button onClick={() => { recRef.current.stream?.getTracks().forEach((t) => t.stop()); setLiveModal(false); }} aria-label="Close" style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20, opacity: .8 }}>×</button>
            </div>
            <div style={{ padding: 22 }}>
              {/* preview */}
              <div style={{ position: 'relative', background: '#000', borderRadius: 12, overflow: 'hidden', aspectRatio: '16/9', marginBottom: 14 }}>
                {camState === 'ready' ? (
                  <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', gap: 10 }}>
                    {camState === 'checking' ? (
                      <><div style={{ width: 34, height: 34, border: '3px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} /><div style={{ fontSize: 13 }}>Requesting camera & mic…</div></>
                    ) : camState === 'denied' ? (
                      <><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="4.9" x2="19.1" y1="4.9" y2="19.1"/></svg><div style={{ fontSize: 13 }}>Camera/mic blocked — allow access in browser settings</div></>
                    ) : (
                      <><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg><div style={{ fontSize: 13 }}>Preview appears after permission check</div></>
                    )}
                  </div>
                )}
                {camState === 'ready' && <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(255,59,48,.9)', color: '#fff', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }}>PREVIEW</div>}
              </div>
              <input className="input" placeholder="Stream title *" value={liveTitle} onChange={(e) => setLiveTitle(e.target.value)} />
              {liveErr && <div className="alert error" style={{ marginTop: 10, fontSize: 13 }}>{liveErr}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
                <button className="btn ghost" onClick={() => { recRef.current.stream?.getTracks().forEach((t) => t.stop()); setLiveModal(false); }}>Cancel</button>
                {camState === 'idle' ? (
                  <button className="btn primary" onClick={async () => {
                    setCamState('checking'); setLiveErr('');
                    if (!window.isSecureContext) { setCamState('denied'); setLiveErr('Camera needs HTTPS or localhost — open via https://nexbd.vercel.app or localhost'); return; }
                    try {
                      let stream: MediaStream;
                      try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
                      catch { stream = await navigator.mediaDevices.getUserMedia({ video: true }); } // video-only fallback
                      recRef.current.stream = stream;
                      setCamState('ready');
                    } catch (e: any) { setCamState('denied'); setLiveErr(`${e?.name || 'Error'}: ${e?.message || 'Permission denied'}`); }
                  }}>Check camera & mic</button>
                ) : (
                  <button className="btn primary" disabled={camState !== 'ready' || !liveTitle.trim()} title={camState !== 'ready' ? 'Check camera first' : !liveTitle.trim() ? 'Enter a title' : 'Broadcasting requires LiveKit'}
                    onClick={() => setLiveErr('Live streaming needs LiveKit Cloud or self-hosted LiveKit + TURN credentials — architecture is ready, awaiting infrastructure. Camera & mic verified working.')}>
                    Go Live
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {sub === 'analytics' && (
        <div className="grid cols-2" style={{ gap: 14 }}>
          {[
            { label: 'Posts', value: myPosts.length },
            { label: 'Stories', value: stories.filter((s) => s.userId === userId).length },
            { label: 'Total likes', value: totals.likes },
            { label: 'Total comments', value: totals.comments },
            { label: 'Total shares', value: totals.shares },
          ].map((m) => (
            <div key={m.label} className="card" style={{ padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>{m.label}</span>
              <strong style={{ fontSize: 20 }}>{m.value}</strong>
            </div>
          ))}
          <div className="card" style={{ gridColumn: '1 / -1', padding: 20 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              <strong>Pending backend tracking:</strong> impressions, reach, follower growth, watch time, and live stats require the analytics event pipeline (approved schema migration). Shown values are real sums from your published posts — nothing is fabricated.
            </div>
          </div>
        </div>
      )}

      {sub === 'comments' && (
        <div className="card" style={{ padding: 0 }}>
          {comments === null && !commentsErr && <div className="muted" style={{ padding: 24, textAlign: 'center' }}>Loading comments…</div>}
          {commentsErr && <div className="alert error" style={{ margin: 16 }}>{commentsErr}</div>}
          {comments?.length === 0 && <div className="muted" style={{ padding: 24, textAlign: 'center' }}>No comments on your recent posts yet.</div>}
          {comments?.map((c) => (
            <div key={c.id} className="list-item">
              <div className="who">
                <div className="name">{(c as CommentRow).authorName || (c as CommentRow).authorUsername || `User ${(c as CommentRow).authorId ?? ''}`}</div>
                <div className="sub">{c.text_content}</div>
                <Link href={`/moments?post=${c.postId}`} className="muted" style={{ fontSize: 11 }}>on: {c.postText || 'post'}…</Link>
              </div>
              <button className="btn sm ghost" onClick={() => delComment(c.id)}>Delete</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
