'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { PremiumIcon } from '@/components/premium-icons';

interface Post {
  id: number;
  userId: number;
  content: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  visibility: string;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  liked?: boolean;
  saved?: boolean;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  isVerified?: boolean;
}

interface PostCardProps {
  post: Post;
  currentUserId?: number;
  onLike?: (postId: number) => void;
  onComment?: (postId: number) => void;
  onShare?: (postId: number) => void;
  onSave?: (postId: number) => void;
  onDelete?: (postId: number) => void;
}

export default function PostCard({
  post,
  currentUserId,
  onLike,
  onComment,
  onShare,
  onSave,
  onDelete,
}: PostCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  const isOwnPost = currentUserId === post.userId;

  const handleLike = async () => {
    if (onLike) {
      onLike(post.id);
    } else {
      try {
        await apiFetch(`/social/posts/${post.id}/like`, { method: 'POST' });
      } catch (err) {
        console.error('Failed to like post:', err);
      }
    }
  };

  const handleComment = async () => {
    if (!showComments) {
      setShowComments(true);
      setLoadingComments(true);
      try {
        const data = await apiFetch<any[]>(`/social/posts/${post.id}/comments`);
        setComments(data);
      } catch (err) {
        console.error('Failed to load comments:', err);
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      await apiFetch(`/social/posts/${post.id}/comments`, { method: 'POST', body: JSON.stringify({ content: newComment }) });
      setNewComment('');
      // Reload comments
      const data = await apiFetch<any[]>(`/social/posts/${post.id}/comments`);
      setComments(data);
    } catch (err) {
      console.error('Failed to post comment:', err);
    }
  };

  const handleShare = async () => {
    if (onShare) {
      onShare(post.id);
    } else {
      try {
        const shareUrl = `${window.location.origin}/moments?post=${post.id}`;
        await navigator.clipboard.writeText(shareUrl);
        alert('Link copied to clipboard!');
      } catch (err) {
        console.error('Failed to share:', err);
      }
    }
  };

  const handleSave = async () => {
    if (onSave) {
      onSave(post.id);
    } else {
      try {
        await apiFetch(`/social/posts/${post.id}/save`, { method: 'POST' });
      } catch (err) {
        console.error('Failed to save post:', err);
      }
    }
  };

  const handleDelete = async () => {
    if (onDelete) {
      onDelete(post.id);
    } else {
      if (confirm('Are you sure you want to delete this post?')) {
        try {
          await apiFetch(`/social/posts/${post.id}`, { method: 'DELETE' });
        } catch (err) {
          console.error('Failed to delete post:', err);
        }
      }
    }
    setShowMenu(false);
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderMedia = () => {
    if (!post.mediaUrl && (!post.mediaUrls || post.mediaUrls.length === 0)) return null;

    const mediaUrls = post.mediaUrls || (post.mediaUrl ? [post.mediaUrl] : []);

    if (mediaUrls.length === 1) {
      return (
        <div style={{ marginTop: '12px' }}>
          <img
            src={mediaUrls[0]}
            alt="Post media"
            style={{
              width: '100%',
              maxHeight: '400px',
              objectFit: 'cover',
              borderRadius: '12px',
            }}
          />
        </div>
      );
    }

    return (
      <div style={{ marginTop: '12px', display: 'grid', gap: '4px', gridTemplateColumns: mediaUrls.length === 2 ? '1fr 1fr' : '1fr 1fr' }}>
        {mediaUrls.slice(0, 4).map((url, index) => (
          <img
            key={index}
            src={url}
            alt={`Post media ${index + 1}`}
            style={{
              width: '100%',
              height: '200px',
              objectFit: 'cover',
              borderRadius: '8px',
            }}
          />
        ))}
        {mediaUrls.length > 4 && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(0,0,0,0.7)',
            color: '#fff',
            padding: '8px 16px',
            borderRadius: '20px',
            fontSize: '14px',
            fontWeight: 600,
          }}>
            +{mediaUrls.length - 4} more
          </div>
        )}
      </div>
    );
  };

  const renderHashtags = (text: string) => {
    const hashtagRegex = /#(\w+)/g;
    const parts = text.split(hashtagRegex);
    
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return (
          <Link
            key={index}
            href={`/moments?tab=trending&tag=${part}`}
            style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}
          >
            #{part}
          </Link>
        );
      }
      return part;
    });
  };

  return (
    <div className="card post post-card" style={{ marginBottom: '16px' }}>
      {/* Header */}
      <div className="meta" style={{ marginBottom: '12px' }}>
        <div className="row" style={{ gap: '12px', alignItems: 'center' }}>
          <Link href={`/u/${post.username || post.userId}`}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: post.avatarUrl ? `url(${post.avatarUrl})` : 'var(--brand)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                flexShrink: 0,
              }}
            />
          </Link>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Link
                href={`/u/${post.username || post.userId}`}
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <strong style={{ fontSize: '15px' }}>{post.displayName || post.username || 'User'}</strong>
              </Link>
              {post.isVerified && (
                <PremiumIcon name="check-circle" size={16} />
              )}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              @{post.username || post.userId} · {formatTime(post.createdAt)}
            </div>
          </div>
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="btn sm ghost"
              style={{ padding: '4px 8px' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="1" />
                <circle cx="12" cy="5" r="1" />
                <circle cx="12" cy="19" r="1" />
              </svg>
            </button>
            {showMenu && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '4px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  zIndex: 10,
                  minWidth: '150px',
                }}
              >
                <button
                  onClick={handleSave}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '8px 12px',
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  {post.saved ? 'Unsave' : 'Save'}
                </button>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/moments?post=${post.id}`);
                    setShowMenu(false);
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '8px 12px',
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  Copy link
                </button>
                {isOwnPost && (
                  <button
                    onClick={handleDelete}
                    style={{
                      display: 'block',
                      width: '100%',
                      padding: '8px 12px',
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: '14px',
                      color: 'var(--danger)',
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ marginBottom: '12px', fontSize: '15px', lineHeight: '1.6' }}>
        {renderHashtags(post.content)}
      </div>

      {/* Media */}
      {renderMedia()}

      {/* Actions */}
      <div className="actions-row" style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
        <button
          onClick={handleLike}
          className={`like-btn ${post.liked ? 'liked' : ''}`}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <PremiumIcon name="heart" size={18} />
          <span>{post.likeCount}</span>
        </button>
        <button
          onClick={handleComment}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <PremiumIcon name="message-circle" size={18} />
          <span>{post.commentCount}</span>
        </button>
        <button
          onClick={handleShare}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <PremiumIcon name="share" size={18} />
          <span>{post.shareCount}</span>
        </button>
        <button
          onClick={handleSave}
          className={post.saved ? 'saved' : ''}
          style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <PremiumIcon name="bookmark" size={18} />
          <span>{post.saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* Comments Section */}
      {showComments && (
        <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
          {loadingComments ? (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
              Loading comments...
            </div>
          ) : comments.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
              No comments yet. Be the first to comment!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
              {comments.map((comment) => (
                <div key={comment.id} style={{ display: 'flex', gap: '10px' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: comment.avatarUrl ? `url(${comment.avatarUrl})` : 'var(--brand)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '14px' }}>
                      <strong>{comment.displayName || comment.username || 'User'}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>{comment.content}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {formatTime(comment.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Comment */}
          <form onSubmit={submitComment} style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Write a comment..."
              style={{
                flex: 1,
                padding: '10px 12px',
                border: '1px solid var(--border)',
                borderRadius: '20px',
                fontSize: '14px',
                outline: 'none',
              }}
            />
            <button type="submit" className="btn sm" disabled={!newComment.trim()}>
              Post
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
