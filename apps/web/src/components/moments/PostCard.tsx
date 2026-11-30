'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, MessageCircle, Share2, Bookmark } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { toggleLike, toggleSave, sharePost, signMedia, fetchComments, createComment, type Post, type RawComment } from '@/lib/moments';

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

function CommentThread({ postId, currentUserId }: { postId: number; currentUserId?: number }) {
  const [comments, setComments] = useState<RawComment[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setComments(await fetchComments(postId));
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
    if (!text.trim()) return;
    try {
      await createComment(postId, text.trim(), replyTo ?? undefined);
      setText('');
      setReplyTo(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to post comment');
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
          <CommentRow c={c} depth={0} />
          {children(c.id).map((r) => <CommentRow key={r.id} c={r} depth={1} />)}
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
        <button className="btn" type="submit" disabled={!text.trim()}>Post</button>
      </form>
    </div>
  );
}

function CommentRow({ c, depth }: { c: RawComment; depth: number }) {
  const body = c.text_content ?? '';
  return (
    <div style={{ marginLeft: depth * 24, marginBottom: 6 }}>
      <Link href={c.username ? `/u/${c.username}` : '/profile'} className="muted" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>
        {c.display_name || c.username || `User ${c.user_id}`}
      </Link>
      <div style={{ fontSize: 14 }}>{body}</div>
    </div>
  );
}

export default function PostCard({ post, currentUserId, onChanged }: Props) {
  const avatarSrc = useSignedMedia(post.avatarUrl);
  const [liked, setLiked] = useState(post.liked);
  const [saved, setSaved] = useState(post.saved);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [showComments, setShowComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');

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

  const onLike = () => {
    const was = liked;
    setLiked(!was);
    setLikeCount((n) => n + (was ? -1 : 1));
    act(() => toggleLike(post.id), () => { setLiked(was); setLikeCount((n) => n + (was ? 1 : -1)); });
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

  return (
    <div className="card" style={{ padding: 16 }}>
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
        <div style={{ position: 'relative' }}>
          <button className="btn ghost" style={{ padding: '4px 8px' }} onClick={() => setMenu(!menu)}>⋯</button>
          {menu && (
            <div style={{ position: 'absolute', right: 0, top: '100%', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,.15)', zIndex: 20, minWidth: 140 }}>
              <button className="btn ghost" style={{ display: 'block', width: '100%', textAlign: 'left' }} onClick={onSave}>{saved ? 'Unsave' : 'Save'}</button>
              {isOwn && <button className="btn ghost" style={{ display: 'block', width: '100%', textAlign: 'left', color: 'var(--error, #DC2626)' }} onClick={() => { setMenu(false); onDelete(); }}>Delete</button>}
            </div>
          )}
        </div>
      </div>

      {post.text && <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{post.text}</div>}
      <MediaGrid ids={post.mediaIds} />
      {error && <div className="alert error" style={{ marginTop: 8, fontSize: 13 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 4, marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
        <button className="btn ghost" style={{ flex: 1 }} onClick={onLike}>
          <Heart size={16} fill={liked ? 'currentColor' : 'none'} color={liked ? '#DC2626' : undefined} /> {likeCount}
        </button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => { setShowComments(!showComments); setCommentCount(post.commentCount); }}>
          <MessageCircle size={16} /> {commentCount}
        </button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={onShare}>
          <Share2 size={16} /> {post.shareCount}
        </button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={onSave}>
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {showComments && <CommentThread postId={post.id} currentUserId={currentUserId} />}
    </div>
  );
}
