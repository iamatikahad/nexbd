'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/ui';
import MomentsSidebar from '@/components/moments/MomentsSidebar';
import StoriesCarousel from '@/components/moments/StoriesCarousel';
import PostComposer from '@/components/moments/PostComposer';
import PostCard from '@/components/moments/PostCard';
import {
  fetchFeed, fetchFollowing, fetchUserPosts, fetchSavedPosts, fetchStories,
  fetchTrendingTags, fetchPostsByTag, createStory, uploadMedia, viewStory, signMedia,
  type Post, type Story, type FollowedUser,
} from '@/lib/moments';

type Tab = 'feed' | 'following' | 'trending' | 'stories' | 'saved' | 'studio';
const TABS: Tab[] = ['feed', 'following', 'trending', 'stories', 'saved', 'studio'];

function MomentsInner() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as Tab) || 'feed';
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab) ? initialTab : 'feed');

  const [user, setUser] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [savedPosts, setSavedPosts] = useState<Post[]>([]);
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [following, setFollowing] = useState<FollowedUser[]>([]);
  const [followingPosts, setFollowingPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [trending, setTrending] = useState<{ tag: string; count: number }[]>([]);
  const [tagPosts, setTagPosts] = useState<Post[] | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [endOfFeed, setEndOfFeed] = useState(false);
  const [error, setError] = useState('');
  const cursorRef = useRef<number | undefined>(undefined);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [showStoryForm, setShowStoryForm] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreview, setStoryPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // auth — never leave the page in infinite Loading
  const [authError, setAuthError] = useState<'auth' | 'network' | null>(null);
  const [authTick, setAuthTick] = useState(0);
  useEffect(() => {
    let live = true;
    setAuthError(null);
    apiFetch<any>('/users/me')
      .then((u) => { if (live) setUser(u ? { ...u, avatarUrl: u.avatar_url ?? u.avatarUrl } : null); })
      .catch((e) => {
        if (!live) return;
        setUser(null);
        const status = (e as any)?.status;
        setAuthError(status === 401 || status === 403 ? 'auth' : 'network');
      });
    return () => { live = false; };
  }, [authTick]);

  const resetFeed = useCallback(async () => {
    cursorRef.current = undefined;
    setEndOfFeed(false);
    setPosts([]);
    const first = await fetchFeed(undefined, 20);
    setPosts(first);
    if (first.length < 20) setEndOfFeed(true);
    else cursorRef.current = first[first.length - 1].id;
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || endOfFeed || tab !== 'feed') return;
    setLoadingMore(true);
    try {
      const more = await fetchFeed(cursorRef.current, 20);
      if (more.length === 0) { setEndOfFeed(true); return; }
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...more.filter((p) => !seen.has(p.id))];
      });
      cursorRef.current = more[more.length - 1].id;
      if (more.length < 20) setEndOfFeed(true);
    } catch (e: any) {
      setError(e?.message || 'Failed to load more');
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, endOfFeed, tab]);

  // tab loads
  useEffect(() => {
    if (authError) { setLoading(false); return; }
    if (!user) return;
    let live = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        if (tab === 'feed') {
          await resetFeed();
        } else if (tab === 'following') {
          const users = await fetchFollowing();
          if (!live) return;
          setFollowing(users);
          const lists = await Promise.all(users.slice(0, 10).map((u) => fetchUserPosts(u.id, 5).catch(() => [] as Post[])));
          if (!live) return;
          const seen = new Set<number>();
          const merged = lists.flat()
            .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
            .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
          setFollowingPosts(merged);
        } else if (tab === 'trending') {
          const tags = await fetchTrendingTags();
          if (!live) return;
          setTrending(tags.map((t) => ({ tag: t.tag, count: t.usage_count ?? t.count ?? 0 })));
          if (activeTag) setTagPosts(await fetchPostsByTag(activeTag));
          else setTagPosts(null);
        } else if (tab === 'stories') {
          setStories(await fetchStories());
        } else if (tab === 'saved') {
          setSavedPosts(await fetchSavedPosts());
        } else if (tab === 'studio') {
          const [mp, st] = await Promise.all([
            fetchUserPosts(user.id, 50).catch(() => [] as Post[]),
            fetchStories().catch(() => [] as Story[]),
          ]);
          if (!live) return;
          setMyPosts(mp);
          setStories(st);
        }
      } catch (e: any) {
        if (live) setError(e?.message || 'Failed to load');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [tab, user, activeTag, resetFeed, authError]);

  // infinite scroll sentinel
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || tab !== 'feed') return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: '400px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [tab, loadMore]);

  const refresh = () => {
    if (tab === 'feed') resetFeed();
    else window.location.reload();
  };

  const submitStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyFile && !storyCaption.trim()) return;
    setBusy(true);
    setError('');
    try {
      let mediaId: number | null = null;
      if (storyFile) mediaId = (await uploadMedia(storyFile, 'STORY')).id;
      await createStory(mediaId, storyCaption.trim());
      setStoryCaption('');
      setStoryFile(null);
      setStoryPreview(null);
      setShowStoryForm(false);
      setStories(await fetchStories());
    } catch (err: any) {
      setError(err?.message || 'Failed to create story');
    } finally {
      setBusy(false);
    }
  };

  const currentPosts =
    tab === 'feed' ? posts :
    tab === 'following' ? followingPosts :
    tab === 'saved' ? savedPosts :
    tab === 'studio' ? myPosts :
    [];

  return (
    <div className="moments-layout">
      <MomentsSidebar />

      <div className="moments-center">
        <PageHeader title="Moments" sub="Community posts, stories and trending topics" />

        {/* Create */}
        <div style={{ marginBottom: 16, position: 'relative' }}>
          <button className="btn" style={{ width: '100%', padding: '12px 16px', fontWeight: 600 }} onClick={() => setShowCreate(!showCreate)}>
            + Create
          </button>
          {showCreate && (
            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 8, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 4px 20px rgba(0,0,0,.15)', zIndex: 100, overflow: 'hidden' }}>
              {[
                { label: 'Create Post', action: () => { setTab('feed'); setShowCreate(false); window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('.moments-center textarea')?.focus(), 50); } },
                { label: 'Create Story', action: () => { setShowStoryForm(true); setShowCreate(false); } },
              ].map((i) => (
                <button key={i.label} onClick={i.action} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '12px 16px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14 }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-secondary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                  {i.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="tabs" style={{ marginBottom: 20 }}>
          {TABS.map((t) => (
            <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => { setTab(t); setActiveTag(null); }}>
              {t === 'trending' ? 'Explore' : t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        {authError && (
          <div className="card" style={{ padding: 32, textAlign: 'center' }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>
              {authError === 'auth' ? 'Session expired' : 'Could not reach the server'}
            </div>
            <div className="muted" style={{ marginBottom: 16 }}>
              {authError === 'auth' ? 'Please sign in again to continue.' : 'Check your connection and try again.'}
            </div>
            {authError === 'auth' ? (
              <a className="btn" href="/login">Go to login</a>
            ) : (
              <button className="btn" onClick={() => setAuthTick((t) => t + 1)}>Retry</button>
            )}
          </div>
        )}
        {error && !authError && <div className="alert error" style={{ marginBottom: 16 }}>{error} <button className="btn ghost" onClick={refresh}>Retry</button></div>}
        {loading && !authError && <div className="muted">Loading…</div>}

        {/* Feed */}
        {tab === 'feed' && !loading && (
          <>
            <PostComposer user={user} onPostCreated={resetFeed} />
            <StoriesCarousel stories={stories.slice(0, 20)} onCreateStory={() => setShowStoryForm(true)} />
            {currentPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} onChanged={resetFeed} />)}
            <div ref={sentinelRef} style={{ height: 1 }} />
            {loadingMore && <div className="muted" style={{ textAlign: 'center', padding: 16 }}>Loading more…</div>}
            {endOfFeed && posts.length > 0 && <div className="muted" style={{ textAlign: 'center', padding: 16 }}>You're all caught up</div>}
            {!loadingMore && posts.length === 0 && (
              <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📸</div>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>No posts yet</div>
                <div>Be the first to share something!</div>
              </div>
            )}
          </>
        )}

        {/* Following */}
        {tab === 'following' && !loading && (
          <>
            {following.length === 0 && <div className="card muted" style={{ padding: 32, textAlign: 'center' }}>You aren't following anyone yet</div>}
            {followingPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} onChanged={() => setTab('following')} />)}
            {following.length > 0 && followingPosts.length === 0 && <div className="card muted" style={{ padding: 32, textAlign: 'center' }}>No posts from people you follow</div>}
          </>
        )}

        {/* Trending / Explore */}
        {tab === 'trending' && !loading && (
          <>
            {!activeTag ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {trending.map((t) => (
                  <button key={t.tag} className="card" style={{ padding: 16, textAlign: 'left', border: 'none', cursor: 'pointer', width: '100%' }} onClick={() => setActiveTag(t.tag)}>
                    <div style={{ fontWeight: 600, color: 'var(--brand)' }}>#{t.tag}</div>
                    <div className="muted" style={{ fontSize: 13 }}>{t.count} posts</div>
                  </button>
                ))}
                {trending.length === 0 && <div className="card muted" style={{ padding: 40, textAlign: 'center' }}>No trending topics yet</div>}
              </div>
            ) : (
              <>
                <button className="btn ghost" onClick={() => setActiveTag(null)} style={{ marginBottom: 12 }}>← All trending</button>
                {(tagPosts ?? []).map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} />)}
                {tagPosts && tagPosts.length === 0 && <div className="card muted" style={{ padding: 32, textAlign: 'center' }}>No posts for #{activeTag}</div>}
              </>
            )}
          </>
        )}

        {/* Stories */}
        {tab === 'stories' && !loading && (
          <StoriesView stories={stories} onViewed={(id) => viewStory(id).catch(() => {})} />
        )}

        {/* Saved */}
        {tab === 'saved' && !loading && (
          <>
            {savedPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} />)}
            {savedPosts.length === 0 && <div className="card muted" style={{ padding: 40, textAlign: 'center' }}>No saved posts</div>}
          </>
        )}

        {/* Creator Studio */}
        {tab === 'studio' && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <section>
              <h3 style={{ marginBottom: 12 }}>My Posts</h3>
              {myPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} />)}
              {myPosts.length === 0 && <div className="card muted" style={{ padding: 24, textAlign: 'center' }}>No posts yet</div>}
            </section>
            <section>
              <h3 style={{ marginBottom: 12 }}>My Stories</h3>
              <StoriesView stories={stories.filter((s) => s.userId === user?.id)} />
            </section>
            <section className="card" style={{ padding: 20 }}>
              <h3 style={{ marginBottom: 8 }}>Analytics</h3>
              <div className="muted">View and engagement analytics are not yet available — pending backend support.</div>
            </section>
          </div>
        )}
      </div>

      {/* Right rail */}
      <div className="moments-right desktop-only">
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>Trending</div>
          {trending.slice(0, 8).map((t) => (
            <button key={t.tag} onClick={() => { setTab('trending'); setActiveTag(t.tag); }} className="btn ghost" style={{ display: 'block', width: '100%', textAlign: 'left', fontSize: 13 }}>
              #{t.tag} <span className="muted">· {t.count}</span>
            </button>
          ))}
          {trending.length === 0 && <div className="muted" style={{ fontSize: 13 }}>Nothing trending</div>}
        </div>
      </div>

      {/* Story modal */}
      {showStoryForm && (
        <div className="modal-backdrop" onClick={() => setShowStoryForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><h3>Create Story</h3><button className="btn ghost" onClick={() => setShowStoryForm(false)}>×</button></div>
            <form onSubmit={submitStory}>
              <div className="form-group">
                <input type="file" accept="image/*,video/*" className="input" onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setStoryFile(f);
                  if (f) { const r = new FileReader(); r.onloadend = () => setStoryPreview(r.result as string); r.readAsDataURL(f); }
                }} />
              </div>
              {storyPreview && <img src={storyPreview} alt="" style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 8, marginBottom: 12 }} />}
              <div className="form-group">
                <input className="input" placeholder="Caption (optional)" value={storyCaption} onChange={(e) => setStoryCaption(e.target.value)} />
              </div>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Share story'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StoriesView({ stories, onViewed }: { stories: Story[]; onViewed?: (id: number) => void }) {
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

export default function MomentsPage() {
  return (
    <Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading…</div>}>
      <MomentsInner />
    </Suspense>
  );
}
