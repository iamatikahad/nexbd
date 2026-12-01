'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Heart, MessageCircle, Share2, Bookmark, Smile, Pencil, Pin, Archive, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { toggleSave, sharePost, signMedia, fetchComments, createComment, deleteCommentById, setReaction, clearReaction, setPostFlag, followUserToggle, editPost, REACTION_EMOJI, type Post, type RawComment, type Reaction } from '@/lib/moments';

// avatar_url is a protected /api/media/:id/content path — needs a signed URL for <img>/<div> use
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
  post: Post;
  currentUserId?: number;
  onChanged?: () => void;
  isFollowing?: boolean;
  onFollowToggle?: (userId: number) => void;
  highlight?: boolean;
  postDomId?: string;
}

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function MediaGrid({ ids }: { ids: number[] }) {
  const [urls, setUrls] = useState<Record<number, string>>({});
  useEffect(() => {
    let live = true;
    ids.forEach((id) => {
      signMedia(id).then((u) => { if (live && u) setUrls((m) => ({ ...m, [id]: u })); }).catch(() => {});
    });
    return () => { live = false; };
  }, [ids]);
  if (!ids.length) return null;
  const cols = ids.length === 1 ? '1fr' : '1fr 1fr';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, marginTop: 10, borderRadius: 12, overflow: 'hidden' }}>
      {ids.map((id) =>
        urls[id] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={urls[id]} alt="" style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} loading="lazy" />
        ) : (
          <div key={id} style={{ aspectRatio: '4/3', background: 'var(--bg-secondary)' }} />
        ),
      )}
    </div>
  );
}

function CommentThread({ postId, currentUserId, onCount }: { postId: number; currentUserId?: number; onCount?: (n: number) => void }) {
  const [comments, setComments] = useState<RawComment[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const rows = await fetchComments(postId);
      setComments(rows);
      onCount?.(rows.length);
      setError('');
    } catch (e: any) {
      setError(e?.message || 'Failed to load comments');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [postId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await createComment(postId, text.trim(), replyTo ?? undefined);
      setText('');
      setReplyTo(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to post comment');
    } finally {
      setBusy(false);
    }
  };

  const roots = comments.filter((c) => !c.parent_id);
  const children = (pid: number) => comments.filter((c) => c.parent_id === pid);

  return (
    <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
      {loading && <div className="muted" style={{ fontSize: 13 }}>Loading comments…</div>}
      {error && <div className="alert error" style={{ fontSize: 13 }}>{error}</div>}
      {roots.map((c) => (
        <div key={c.id} style={{ marginBottom: 10 }}>
          <CommentRow c={c} depth={0} currentUserId={currentUserId} onDeleted={load} />
          {children(c.id).map((r) => <CommentRow key={r.id} c={r} depth={1} currentUserId={currentUserId} onDeleted={load} />)}
          <button className="btn ghost" style={{ fontSize: 12, padding: '2px 8px' }} onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>
            {replyTo === c.id ? 'Cancel' : 'Reply'}
          </button>
        </div>
      ))}
      {!loading && roots.length === 0 && !error && <div className="muted" style={{ fontSize: 13 }}>No comments yet</div>}
      <form onSubmit={submit} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input
          className="input"
          style={{ flex: 1, fontSize: 14 }}
          placeholder={replyTo ? 'Write a reply…' : 'Write a comment…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn" type="submit" disabled={!text.trim() || busy}>{busy ? 'Posting…' : 'Post'}</button>
      </form>
    </div>
  );
}

function CommentRow({ c, depth, currentUserId, onDeleted }: { c: RawComment; depth: number; currentUserId?: number; onDeleted?: () => void }) {
  const body = c.text_content ?? '';
  const canDelete = currentUserId != null && c.user_id === currentUserId;
  const del = async () => {
    if (!confirm('Delete this comment?')) return;
    try { await deleteCommentById(c.id); onDeleted?.(); } catch { /* keep comment, show nothing fake */ }
  };
  return (
    <div style={{ marginLeft: depth * 24, marginBottom: 6 }}>
      <Link href={c.username ? `/u/${c.username}` : '/profile'} className="muted" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>
        {c.display_name || c.username || `User ${c.user_id}`}
      </Link>
      <div style={{ fontSize: 14 }}>{body}</div>
      {canDelete && (
        <button className="btn ghost" style={{ fontSize: 11, padding: '0 6px', color: 'var(--error, #DC2626)', marginLeft: 8 }} onClick={del}>Delete</button>
      )}
    </div>
  );
}

export default function PostCard({ post, currentUserId, onChanged, isFollowing, onFollowToggle, highlight, postDomId }: Props) {
  const avatarSrc = useSignedMedia(post.avatarUrl);
  const [liked, setLiked] = useState(post.liked);
  const [saved, setSaved] = useState(post.saved);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [showComments, setShowComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');
  const [showReactions, setShowReactions] = useState(false);
  const [myReaction, setMyReaction] = useState<Reaction | null>((post.myReaction as Reaction) ?? null);
  const reactBusyRef = useRef(false);
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({});
  const [followBusy, setFollowBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const [editBusy, setEditBusy] = useState(false);

  const isOwn = currentUserId === post.userId;

  const act = async (fn: () => Promise<unknown>, rollback: () => void) => {
    try {
      await fn();
      onChanged?.();
    } catch (e: any) {
      rollback();
      setError(e?.message || 'Action failed');
    }
  };

  // heart button = LIKE reaction on the unified post_reactions system
  const onLike = () => {
    if (myReaction === 'LIKE') onUnreact();
    else onReact('LIKE');
  };

  const onSave = () => {
    const was = saved;
    setSaved(!was);
    act(() => toggleSave(post.id), () => setSaved(was));
  };

  const onShare = async () => {
    try {
      await sharePost(post.id);
      onChanged?.();
    } catch (e: any) {
      setError(e?.message || 'Share failed');
    }
  };

  const onDelete = async () => {
    if (!confirm('Delete this post?')) return;
    try {
      await apiFetch(`/posts/${post.id}`, { method: 'DELETE' });
      onChanged?.();
    } catch (e: any) {
      setError(e?.message || 'Delete failed');
    }
  };

  const onFollow = async () => {
    if (followBusy || isOwn) return;
    setFollowBusy(true);
    try {
      await followUserToggle(post.userId);
      onFollowToggle?.(post.userId);
      onChanged?.();
    } catch (e: any) {
      setError(e?.message || 'Follow failed');
    } finally {
      setFollowBusy(false);
    }
  };

  const onReact = async (r: Reaction) => {
    if (reactBusyRef.current) return;
    reactBusyRef.current = true;
    const prev = myReaction;
    setMyReaction(r);
    setShowReactions(false);
    try {
      const sum = await setReaction(post.id, r) as any;
      if (sum?.breakdown) {
        const counts: Record<string, number> = {};
        for (const [k, v] of Object.entries(sum.breakdown)) counts[k] = v as number;
        setReactionCounts(counts);
        if (typeof sum.total === 'number') setLikeCount(sum.total);
      }
      // no onChanged() — a feed reload would remount this card and wipe myReaction
    } catch (e: any) {
      setMyReaction(prev);
      setError(e?.message || 'Reaction failed');
    } finally {
      reactBusyRef.current = false;
    }
  };

  const onUnreact = async () => {
    if (reactBusyRef.current) return;
    reactBusyRef.current = true;
    const prev = myReaction;
    setMyReaction(null);
    try { await clearReaction(post.id); } catch { setMyReaction(prev); }
    finally { reactBusyRef.current = false; }
  };

  const onFlag = async (flag: 'pin' | 'archive', value: boolean) => {
    setMenu(false);
    try { await setPostFlag(post.id, flag, value); onChanged?.(); }
    catch (e: any) { setError(e?.message || `${flag} failed`); }
  };

  const onEditSave = async () => {
    if (!editText.trim() || editBusy) return;
    setEditBusy(true);
    try {
      await editPost(post.id, editText.trim(), post.visibility);
      setEditing(false);
      onChanged?.();
    } catch (e: any) {
      setError(e?.message || 'Edit failed');
    } finally {
      setEditBusy(false);
    }
  };

  return (
    <div id={postDomId} className="card" style={{ padding: 16, outline: highlight ? '2px solid var(--brand)' : 'none', outlineOffset: 2, transition: 'outline-color .3s' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
        <Link href={post.username ? `/u/${post.username}` : '/profile'} style={{ textDecoration: 'none' }}>
          <div style={{
            width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
            background: avatarSrc ? `url(${avatarSrc}) center/cover` : 'var(--brand)',
          }} />
        </Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link href={post.username ? `/u/${post.username}` : '/profile'} style={{ fontWeight: 600, color: 'var(--text)', textDecoration: 'none' }}>
            {post.displayName || post.username || `User ${post.userId}`}
          </Link>
          <div className="muted" style={{ fontSize: 12 }}>{timeAgo(post.createdAt)} · {post.visibility}</div>
        </div>
        {!isOwn && onFollowToggle && (
          <button className="btn" style={{ padding: '4px 12px', fontSize: 12 }} disabled={followBusy} onClick={onFollow}>
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        )}
        <div style={{ position: 'relative' }}>
          <button className="btn ghost" style={{ padding: '4px 8px' }} onClick={() => setMenu(!menu)}>⋯</button>
          {menu && (
            <div style={{ position: 'absolute', right: 0, top: '100%', marginTop: 6, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 8px 28px rgba(0,0,0,.18)', zIndex: 20, minWidth: 180, padding: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {[
                { label: saved ? 'Remove from saved' : 'Save post', icon: <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />, danger: false, action: () => { setMenu(false); onSave(); } },
                ...(isOwn ? [
                  { label: 'Edit post', icon: <Pencil size={15} />, danger: false, action: () => { setMenu(false); setEditText(post.text); setEditing(true); } },
                  { label: post.isPinned ? 'Unpin from top' : 'Pin to top', icon: <Pin size={15} />, danger: false, action: () => { setMenu(false); onFlag('pin', !post.isPinned); } },
                  { label: post.isArchived ? 'Restore post' : 'Archive post', icon: <Archive size={15} />, danger: false, action: () => { setMenu(false); if (post.isArchived ? confirm('Restore this post?') : confirm('Archive this post?')) onFlag('archive', !post.isArchived); } },
                  { label: 'Delete post', icon: <Trash2 size={15} />, danger: true, action: () => { setMenu(false); onDelete(); } },
                ] : []),
              ].map((item) => (
                <button key={item.label} onClick={item.action}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 12px', border: 'none', borderRadius: 8, background: 'transparent', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: item.danger ? 'var(--error, #DC2626)' : 'var(--text)', textAlign: 'left' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-secondary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                  {item.icon}{item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {post.isPinned && <div className="muted" style={{ fontSize: 11, marginBottom: 6 }}>📌 Pinned</div>}
      {editing ? (
        <div>
          <textarea className="input" rows={3} style={{ width: '100%', fontSize: 14 }} value={editText} onChange={(e) => setEditText(e.target.value)} />
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <button className="btn" style={{ padding: '4px 14px', fontSize: 13 }} disabled={editBusy || !editText.trim()} onClick={onEditSave}>Save</button>
            <button className="btn ghost" style={{ padding: '4px 14px', fontSize: 13 }} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : post.text && <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{post.text}</div>}
      <MediaGrid ids={post.mediaIds} />
      {error && <div className="alert error" style={{ marginTop: 8, fontSize: 13 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 2, marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 8, position: 'relative' }}>
        <button className="btn ghost" style={{ flex: 1, minWidth: 0, padding: '4px 2px', fontSize: 12 }} onClick={onLike} title="React">
          {myReaction ? <span style={{ fontSize: 16 }}>{REACTION_EMOJI[myReaction]}</span> : <Heart size={16} fill={liked ? 'currentColor' : 'none'} color={liked ? '#DC2626' : undefined} />} {likeCount}
        </button>
        <button className="btn ghost" style={{ flex: '0 0 30px', minWidth: 0, padding: '4px 0' }} onClick={() => setShowReactions(!showReactions)} aria-label="Choose reaction"><Smile size={15} /></button>
        {showReactions && (
          <div style={{ position: 'absolute', bottom: '100%', left: 0, display: 'flex', gap: 4, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 24, padding: '6px 10px', boxShadow: '0 4px 16px rgba(0,0,0,.18)', zIndex: 30 }}>
            {(Object.keys(REACTION_EMOJI) as Reaction[]).map((r) => (
              <button key={r} onClick={() => (myReaction === r ? onUnreact() : onReact(r))} title={r} style={{ fontSize: 20, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}>{REACTION_EMOJI[r]}</button>
            ))}
          </div>
        )}
        <button className="btn ghost" style={{ flex: 1, minWidth: 0, padding: '4px 2px', fontSize: 12 }} onClick={() => { setShowComments(!showComments); setCommentCount(post.commentCount); }}>
          <MessageCircle size={15} /> {commentCount}
        </button>
        <button className="btn ghost" style={{ flex: 1, minWidth: 0, padding: '4px 2px', fontSize: 12 }} onClick={onShare}>
          <Share2 size={15} /> {post.shareCount}
        </button>
        <button className="btn ghost" style={{ flex: 1, minWidth: 0, padding: '4px 2px' }} onClick={onSave}>
          <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {showComments && <CommentThread postId={post.id} currentUserId={currentUserId} />}
    </div>
  );
}
