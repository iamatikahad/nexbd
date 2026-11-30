'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { fetchFeed, fetchStories, createPost, createStory, uploadMedia, toggleLike, toggleSave, sharePost, deletePost, fetchUserPosts, signMedia, type Post, type Story } from '@/lib/moments';
import { PageHeader } from '@/components/ui';
import { Heart, MessageCircle, Share, Bookmark, Plus, Video, Mic, Radio } from 'lucide-react';
import MomentsSidebar from '@/components/moments/MomentsSidebar';
import StoriesCarousel from '@/components/moments/StoriesCarousel';
import PostComposer from '@/components/moments/PostComposer';
import PostCard from '@/components/moments/PostCard';
import TrendingTopics from '@/components/moments/TrendingTopics';
import CreatorStudioDashboard from '@/components/moments/CreatorStudioDashboard';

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

interface Story {
  id: number;
  userId: number;
  mediaUrl?: string;
  caption?: string;
  createdAt: string;
  expiresAt: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
}

interface Video {
  id: number;
  title: string;
  description?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  status: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

interface Podcast {
  id: number;
  title: string;
  description?: string;
  coverImageUrl?: string;
  status: string;
  episodeCount: number;
  createdAt: string;
}

interface LiveStream {
  id: number;
  title: string;
  description?: string;
  status: string;
  viewerCount: number;
  startedAt?: string;
  endedAt?: string;
}

export default function MomentsPage() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [saved, setSaved] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [trending, setTrending] = useState<{ tag: string; count: number }[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [podcasts, setPodcasts] = useState<Podcast[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStream[]>([]);
  const [tab, setTab] = useState(searchParams.get('tab') || 'feed');
  const [loading, setLoading] = useState(true);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showStoryForm, setShowStoryForm] = useState(false);
  const [showPostForm, setShowPostForm] = useState(false);
  const [showVideoForm, setShowVideoForm] = useState(false);
  const [showLiveForm, setShowLiveForm] = useState(false);
  const [showPodcastForm, setShowPodcastForm] = useState(false);
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [photo, setPhoto] = useState<File | null>(null);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyPhoto, setStoryPhoto] = useState<File | null>(null);
  const [storyHours, setStoryHours] = useState(24);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoDesc, setVideoDesc] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveDesc, setLiveDesc] = useState('');
  const [podcastTitle, setPodcastTitle] = useState('');
  const [podcastDesc, setPodcastDesc] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPosts = useCallback(async () => {
    try {
      const data = await apiFetch<Post[]>('/social/posts');
      setPosts(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load posts');
    }
  }, []);

  const loadSaved = useCallback(async () => {
    try {
      const data = await apiFetch<Post[]>('/social/posts/saved');
      setSaved(data);
    } catch (err) {
      // silently fail
    }
  }, []);

  const loadStories = useCallback(async () => {
    try {
      const data = await apiFetch<Story[]>('/social/stories');
      setStories(data);
    } catch (err) {
      // silently fail
    }
  }, []);

  const loadTrending = useCallback(async () => {
    try {
      const data = await apiFetch<{ tag: string; count: number }[]>('/social/trending');
      setTrending(data);
    } catch (err) {
      // silently fail
    }
  }, []);

  const loadStudio = useCallback(async () => {
    try {
      const [videosData, podcastsData, liveData] = await Promise.all([
        apiFetch<Video[]>('/studio/videos'),
        apiFetch<Podcast[]>('/studio/podcasts'),
        apiFetch<LiveStream[]>('/studio/live'),
      ]);
      setVideos(videosData || []);
      setPodcasts(podcastsData || []);
      setLiveStreams(liveData || []);
    } catch (err) {
      // silently fail
    }
  }, []);

  useEffect(() => {
    // Load current user
    apiFetch<any>('/auth/me').then(setUser).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      loadPosts(),
      loadSaved(),
      loadStories(),
      loadTrending(),
      tab === 'studio' ? loadStudio() : Promise.resolve(),
    ]).finally(() => setLoading(false));
  }, [user, tab, loadPosts, loadSaved, loadStories, loadTrending, loadStudio]);

  // Handle URL parameters for create actions
  useEffect(() => {
    const createParam = searchParams.get('create');
    if (createParam === 'post') setShowPostForm(true);
    if (createParam === 'story') setShowStoryForm(true);
    if (createParam === 'video') setShowVideoForm(true);
    if (createParam === 'live') setShowLiveForm(true);
    if (createParam === 'podcast') setShowPodcastForm(true);
  }, [searchParams]);

  const submitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('content', content);
      form.append('visibility', visibility);
      if (photo) form.append('photo', photo);
      await apiFetch('/social/posts', { method: 'POST', body: form });
      setContent('');
      setPhoto(null);
      setShowPostForm(false);
      loadPosts();
    } catch (err: any) {
      setError(err.message || 'Failed to post');
    } finally {
      setBusy(false);
    }
  };

  const submitStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('caption', storyCaption);
      form.append('expiresInHours', String(storyHours));
      if (storyPhoto) form.append('photo', storyPhoto);
      await apiFetch('/social/stories', { method: 'POST', body: form });
      setStoryCaption('');
      setStoryPhoto(null);
      setShowStoryForm(false);
      loadStories();
    } catch (err: any) {
      setError(err.message || 'Failed to create story');
    } finally {
      setBusy(false);
    }
  };

  const submitVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('title', videoTitle);
      form.append('description', videoDesc);
      if (videoFile) form.append('media', videoFile);
      await apiFetch('/studio/videos', { method: 'POST', body: form });
      setVideoTitle('');
      setVideoDesc('');
      setVideoFile(null);
      setShowVideoForm(false);
      if (tab === 'studio') loadStudio();
    } catch (err: any) {
      setError(err.message || 'Failed to upload video');
    } finally {
      setBusy(false);
    }
  };

  const submitLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiFetch('/studio/live', { method: 'POST', body: JSON.stringify({ title: liveTitle, description: liveDesc }) });
      setLiveTitle('');
      setLiveDesc('');
      setShowLiveForm(false);
      if (tab === 'studio') loadStudio();
    } catch (err: any) {
      setError(err.message || 'Failed to create live stream');
    } finally {
      setBusy(false);
    }
  };

  const submitPodcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiFetch('/studio/podcasts', { method: 'POST', body: JSON.stringify({ title: podcastTitle, description: podcastDesc }) });
      setPodcastTitle('');
      setPodcastDesc('');
      setShowPodcastForm(false);
      if (tab === 'studio') loadStudio();
    } catch (err: any) {
      setError(err.message || 'Failed to create podcast');
    } finally {
      setBusy(false);
    }
  };

  const likePost = async (id: number) => {
    try {
      await apiFetch(`/social/posts/${id}/like`, { method: 'POST' });
      loadPosts();
    } catch (err) {
      // silently fail
    }
  };

  const commentPost = async (id: number) => {
    const comment = prompt('Write a comment:');
    if (!comment) return;
    try {
      await apiFetch(`/social/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content: comment }) });
      loadPosts();
    } catch (err: any) {
      setError(err.message || 'Failed to comment');
    }
  };

  const sharePost = async (id: number) => {
    try {
      await apiFetch(`/social/posts/${id}/share`, { method: 'POST' });
      loadPosts();
    } catch (err) {
      // silently fail
    }
  };

  const savePost = async (id: number) => {
    try {
      await apiFetch(`/social/posts/${id}/save`, { method: 'POST' });
      loadSaved();
      loadPosts();
    } catch (err) {
      // silently fail
    }
  };

  const deletePost = async (id: number) => {
    if (!confirm('Delete this post?')) return;
    try {
      await apiFetch(`/social/posts/${id}`, { method: 'DELETE' });
      loadPosts();
    } catch (err: any) {
      setError(err.message || 'Failed to delete');
    }
  };

  const followUser = async (userId: number) => {
    try {
      await apiFetch(`/social/users/${userId}/follow`, { method: 'POST' });
      loadPosts();
    } catch (err) {
      // silently fail
    }
  };

  const currentList = tab === 'saved' ? saved : posts;

  return (
    <div className="moments-layout">
      {/* Left Sidebar */}
      <MomentsSidebar activeTab={tab} />

      {/* Center Feed */}
      <div className="moments-center">
        <PageHeader title="Moments" sub="Community posts, stories and trending topics" />

        {/* Create Button */}
        <div style={{ marginBottom: '16px', position: 'relative' }}>
          <button
            className="btn"
            onClick={() => setShowCreateMenu(!showCreateMenu)}
            style={{ width: '100%', padding: '12px 16px', fontSize: '15px', fontWeight: 600 }}
          >
            <Plus size={18} /> Create
          </button>
          {showCreateMenu && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: '8px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                zIndex: 100,
                overflow: 'hidden',
              }}
            >
              {[
                { label: 'Create Post', icon: 'message-circle', action: () => { setShowPostForm(true); setShowCreateMenu(false); } },
                { label: 'Create Story', icon: 'image', action: () => { setShowStoryForm(true); setShowCreateMenu(false); } },
                { label: 'Upload Video', icon: 'video', action: () => { setShowVideoForm(true); setShowCreateMenu(false); } },
                { label: 'Go Live', icon: 'radio', action: () => { setShowLiveForm(true); setShowCreateMenu(false); } },
                { label: 'Publish Podcast', icon: 'mic', action: () => { setShowPodcastForm(true); setShowCreateMenu(false); } },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={item.action}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    width: '100%',
                    padding: '12px 16px',
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontSize: '14px',
                    transition: 'background 0.2s ease',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <span style={{ fontSize: '18px' }}>{item.icon === 'message-circle' ? '💬' : item.icon === 'image' ? '🖼️' : item.icon === 'video' ? '🎥' : item.icon === 'radio' ? '📡' : '🎙️'}</span>
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Stories Carousel */}
        {tab === 'feed' && (
          <StoriesCarousel stories={stories} onCreateStory={() => setShowStoryForm(true)} />
        )}

        {/* Feed Tabs */}
        <div className="tabs" style={{ marginBottom: '24px' }}>
          <button className={`tab ${tab === 'feed' ? 'active' : ''}`} onClick={() => setTab('feed')}>
            Feed
          </button>
          <button className={`tab ${tab === 'saved' ? 'active' : ''}`} onClick={() => setTab('saved')}>
            Saved
          </button>
          <button className={`tab ${tab === 'trending' ? 'active' : ''}`} onClick={() => setTab('trending')}>
            Trending
          </button>
          <button className={`tab ${tab === 'studio' ? 'active' : ''}`} onClick={() => setTab('studio')}>
            Creator Studio
          </button>
        </div>

        {error && <div className="alert error" style={{ marginBottom: 16 }}>{error}</div>}
        {loading && <div className="muted">Loading…</div>}

        {/* Creator Studio Tab */}
        {tab === 'studio' && <CreatorStudioDashboard user={user} />}

        {/* Trending Tab */}
        {tab === 'trending' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {trending.map((t) => (
              <div key={t.tag} className="card" style={{ padding: '16px' }}>
                <div style={{ fontWeight: 600, color: 'var(--brand)', marginBottom: '8px' }}>#{t.tag}</div>
                <div className="muted">{t.count} posts</div>
              </div>
            ))}
            {trending.length === 0 && !loading && (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No trending topics yet
              </div>
            )}
          </div>
        )}

        {/* Feed Tab */}
        {tab === 'feed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <PostComposer user={user} onPostCreated={loadPosts} />
            {currentList.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                currentUserId={user?.id}
                onLike={likePost}
                onComment={commentPost}
                onShare={sharePost}
                onSave={savePost}
                onDelete={deletePost}
              />
            ))}
            {!loading && currentList.length === 0 && (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📸</div>
                <div style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>No posts yet</div>
                <div>Be the first to share something!</div>
              </div>
            )}
          </div>
        )}

        {/* Saved Tab */}
        {tab === 'saved' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {currentList.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                currentUserId={user?.id}
                onLike={likePost}
                onComment={commentPost}
                onShare={sharePost}
                onSave={savePost}
                onDelete={deletePost}
              />
            ))}
            {!loading && currentList.length === 0 && (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔖</div>
                <div style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>No saved posts</div>
                <div>Save posts to see them here</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Sidebar */}
      <div className="moments-right desktop-only">
        <div className="card">
          <TrendingTopics />
        </div>
      </div>

      {/* Create Modals */}
      {showPostForm && (
        <div className="modal-backdrop" onClick={() => setShowPostForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create Post</h3>
              <button className="btn ghost" onClick={() => setShowPostForm(false)}>×</button>
            </div>
            <form onSubmit={submitPost}>
              <div className="form-group">
                <textarea
                  className="input"
                  rows={4}
                  placeholder="What's on your mind?"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <select className="input" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                  <option value="PUBLIC">Public</option>
                  <option value="FRIENDS">Friends</option>
                  <option value="PRIVATE">Only me</option>
                </select>
              </div>
              <div className="form-group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                  className="input"
                />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post'}</button>
            </form>
          </div>
        </div>
      )}

      {showStoryForm && (
        <div className="modal-backdrop" onClick={() => setShowStoryForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create Story</h3>
              <button className="btn ghost" onClick={() => setShowStoryForm(false)}>×</button>
            </div>
            <form onSubmit={submitStory}>
              <div className="form-group">
                <input
                  type="text"
                  className="input"
                  placeholder="Add a caption (optional)"
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                />
              </div>
              <div className="form-group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setStoryPhoto(e.target.files?.[0] || null)}
                  className="input"
                />
              </div>
              <div className="form-group">
                <label className="muted" style={{ fontSize: '13px' }}>Expires in (hours)</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={168}
                  value={storyHours}
                  onChange={(e) => setStoryHours(Number(e.target.value))}
                />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post story'}</button>
            </form>
          </div>
        </div>
      )}

      {showVideoForm && (
        <div className="modal-backdrop" onClick={() => setShowVideoForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Upload Video</h3>
              <button className="btn ghost" onClick={() => setShowVideoForm(false)}>×</button>
            </div>
            <form onSubmit={submitVideo}>
              <div className="form-group">
                <input
                  type="text"
                  className="input"
                  placeholder="Video title"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <textarea
                  className="input"
                  rows={3}
                  placeholder="Description (optional)"
                  value={videoDesc}
                  onChange={(e) => setVideoDesc(e.target.value)}
                />
              </div>
              <div className="form-group">
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  className="input"
                />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
            </form>
          </div>
        </div>
      )}

      {showLiveForm && (
        <div className="modal-backdrop" onClick={() => setShowLiveForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Go Live</h3>
              <button className="btn ghost" onClick={() => setShowLiveForm(false)}>×</button>
            </div>
            <form onSubmit={submitLive}>
              <div className="form-group">
                <input
                  type="text"
                  className="input"
                  placeholder="Stream title"
                  value={liveTitle}
                  onChange={(e) => setLiveTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <textarea
                  className="input"
                  rows={3}
                  placeholder="Description (optional)"
                  value={liveDesc}
                  onChange={(e) => setLiveDesc(e.target.value)}
                />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Start stream'}</button>
            </form>
          </div>
        </div>
      )}

      {showPodcastForm && (
        <div className="modal-backdrop" onClick={() => setShowPodcastForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create Podcast</h3>
              <button className="btn ghost" onClick={() => setShowPodcastForm(false)}>×</button>
            </div>
            <form onSubmit={submitPodcast}>
              <div className="form-group">
                <input
                  type="text"
                  className="input"
                  placeholder="Podcast title"
                  value={podcastTitle}
                  onChange={(e) => setPodcastTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <textarea
                  className="input"
                  rows={3}
                  placeholder="Description (optional)"
                  value={podcastDesc}
                  onChange={(e) => setPodcastDesc(e.target.value)}
                />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
