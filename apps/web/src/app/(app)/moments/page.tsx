'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/ui';
import MomentsSidebar from '@/components/moments/MomentsSidebar';
import StoriesCarousel from '@/components/moments/StoriesCarousel';
import PostComposer from '@/components/moments/PostComposer';
import PostCard from '@/components/moments/PostCard';
import StoryViewer from '@/components/moments/StoryViewer';
import PeopleRail from '@/components/moments/PeopleRail';
import {
  fetchFeed, fetchFollowing, fetchUserPosts, fetchSavedPosts, fetchStories, fetchArchivedPosts, mapPost, type RawPost,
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
  const [archivedPosts, setArchivedPosts] = useState<Post[]>([]);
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

  const [storyViewer, setStoryViewer] = useState<{ open: boolean; index: number }>({ open: false, index: 0 });
  const [followIds, setFollowIds] = useState<Set<number>>(new Set());
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [deepPost, setDeepPost] = useState<Post | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [showStoryForm, setShowStoryForm] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreview, setStoryPreview] = useState<string | null>(null);
  const storyInputRef = useRef<HTMLInputElement>(null);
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

  // follow state for post cards (single fetch, shared Set)
  useEffect(() => {
    if (!user) return;
    fetchFollowing().then((u) => setFollowIds(new Set(u.map((x) => x.id)))).catch(() => {});
  }, [user]);

  const onFollowToggle = useCallback((userId: number) => {
    setFollowIds((prev) => {
      const next = new Set(prev);
      // backend toggles; we don't know direction here — PostCard refetches via onChanged,
      // so flip optimistically and let the next fetch correct it
      if (next.has(userId)) next.delete(userId); else next.add(userId);
      return next;
    });
  }, []);

  // deep link: /moments?post=:id
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('post');
    const pid = raw ? parseInt(raw, 10) : NaN;
    if (!pid) return;
    setHighlightId(pid);
    apiFetch<RawPost>(`/posts/${pid}`)
      .then((r) => { if (r) setDeepPost(mapPost(r)); })
      .catch(() => setDeepPost(null));
  }, []);

  // scroll to highlighted post once rendered
  useEffect(() => {
    if (!highlightId) return;
    const el = document.getElementById(`post-${highlightId}`);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => setHighlightId(null), 4000); }
  }, [highlightId, posts, deepPost]);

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
          const [mp, st, ap] = await Promise.all([
            fetchUserPosts(user.id, 50).catch(() => [] as Post[]),
            fetchStories().catch(() => [] as Story[]),
            fetchArchivedPosts(50).catch(() => [] as Post[]),
          ]);
          if (!live) return;
          setMyPosts(mp);
          setStories(st);
          setArchivedPosts(ap);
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

  // group stories by author so the viewer plays each user's stories in sequence
  const viewerStories = useMemo(() => {
    const order: number[] = [];
    const map = new Map<number, Story[]>();
    stories.forEach((s) => {
      const k = s.userId ?? 0;
      if (!map.has(k)) { map.set(k, []); order.push(k); }
      map.get(k)!.push(s);
    });
    return order.flatMap((k) => map.get(k)!);
  }, [stories]);

  return (
    <div className="moments-layout">
      <MomentsSidebar />

      <div className="moments-center">
        <PageHeader title="Moments" sub="Community posts, stories and trending topics" />

        {/* Create */}
        <div style={{ marginBottom: 16 }}>
          <button className="btn" style={{ width: '100%', padding: '12px 16px', fontWeight: 600 }} onClick={() => setShowCreate(true)}>
            + Create
          </button>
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
            <StoriesCarousel stories={viewerStories.slice(0, 20)} onCreateStory={() => setShowStoryForm(true)}
              onOpenStory={(i) => setStoryViewer({ open: true, index: i })} />
            {currentPosts.map((p) => (
              <PostCard key={p.id} post={p} currentUserId={user?.id} onChanged={resetFeed}
                isFollowing={followIds.has(p.userId)} onFollowToggle={onFollowToggle}
                highlight={highlightId === p.id} postDomId={`post-${p.id}`} />
            ))}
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
            {followingPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} onChanged={() => setTab('following')} isFollowing onFollowToggle={onFollowToggle} postDomId={`post-${p.id}`} />)}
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
                {(tagPosts ?? []).map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} isFollowing={followIds.has(p.userId)} onFollowToggle={onFollowToggle} postDomId={`post-${p.id}`} />)}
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
            {savedPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} isFollowing={followIds.has(p.userId)} onFollowToggle={onFollowToggle} postDomId={`post-${p.id}`} />)}
            {savedPosts.length === 0 && <div className="card muted" style={{ padding: 40, textAlign: 'center' }}>No saved posts</div>}
          </>
        )}

        {/* Creator Studio */}
        {tab === 'studio' && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <section>
              <h3 style={{ marginBottom: 12 }}>My Posts</h3>
              {myPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} postDomId={`post-${p.id}`} />)}
              {myPosts.length === 0 && <div className="card muted" style={{ padding: 24, textAlign: 'center' }}>No posts yet</div>}
            </section>
            <section>
              <h3 style={{ marginBottom: 12 }}>My Stories</h3>
              <StoriesView stories={stories.filter((s) => s.userId === user?.id)} />
            </section>
            <section>
              <h3 style={{ marginBottom: 12 }}>Archived Posts</h3>
              {archivedPosts.map((p) => <PostCard key={p.id} post={p} currentUserId={user?.id} onChanged={() => setTab('studio')} postDomId={`post-${p.id}`} />)}
              {archivedPosts.length === 0 && <div className="card muted" style={{ padding: 24, textAlign: 'center' }}>No archived posts</div>}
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
        <PeopleRail meId={user?.id} excludeIds={followIds} />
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

      {/* Deep-linked post that isn't in the current feed */}
      {deepPost && tab === 'feed' && !currentPosts.some((p) => p.id === deepPost.id) && (
        <div style={{ marginBottom: 12 }}>
          <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Linked post</div>
          <PostCard post={deepPost} currentUserId={user?.id} onChanged={resetFeed}
            isFollowing={followIds.has(deepPost.userId)} onFollowToggle={onFollowToggle}
            highlight postDomId={`post-${deepPost.id}`} />
        </div>
      )}

      {/* Story viewer */}
      {storyViewer.open && viewerStories.length > 0 && (
        <StoryViewer
          stories={viewerStories}
          startIndex={Math.min(storyViewer.index, viewerStories.length - 1)}
          meId={user?.id ?? null}
          onClose={() => setStoryViewer({ open: false, index: 0 })}
        />
      )}

      {/* Create menu modal */}
      {showCreate && (
        <div className="overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <div className="modal-header" style={{ alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>What do you want to share?</h3>
              <button className="btn ghost" onClick={() => setShowCreate(false)} aria-label="Close"
                style={{ fontSize: 20, lineHeight: 1, padding: '4px 10px', color: 'var(--text-muted)' }}>×</button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                {
                  label: 'Create Post', desc: 'Share a photo, video or thought with your followers',
                  icon: (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                  ),
                  action: () => { setTab('feed'); setShowCreate(false); window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('.moments-center textarea')?.focus(), 80); },
                },
                {
                  label: 'Create Story', desc: 'Share a moment that disappears after 24 hours',
                  icon: (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FF9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="#FF9500"/></svg>
                  ),
                  action: () => { setShowStoryForm(true); setShowCreate(false); },
                },
              ].map((o) => (
                <button key={o.label} onClick={o.action}
                  style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-secondary)', cursor: 'pointer', textAlign: 'left', transition: 'transform .15s, box-shadow .15s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(0,0,0,.12)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{o.icon}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>{o.label}</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{o.desc}</div>
                  </div>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="m9 18 6-6-6-6"/></svg>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Story modal */}
      {showStoryForm && (
        <div className="overlay" onClick={() => setShowStoryForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header"><h3>Create Story</h3><button className="btn ghost" onClick={() => setShowStoryForm(false)} aria-label="Close">×</button></div>
            <form onSubmit={submitStory} style={{ padding: 20 }}>
              <input ref={storyInputRef} type="file" accept="image/*,video/*" hidden
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setStoryFile(f);
                  if (f) { const r = new FileReader(); r.onloadend = () => setStoryPreview(r.result as string); r.readAsDataURL(f); }
                  e.target.value = '';
                }} />
              {storyPreview ? (
                <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', marginBottom: 14, background: '#000' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={storyPreview} alt="Story preview" style={{ width: '100%', maxHeight: 320, objectFit: 'contain', display: 'block' }} />
                  <button type="button" className="btn ghost" onClick={() => { setStoryFile(null); setStoryPreview(null); }}
                    style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: '50%', width: 30, height: 30, padding: 0 }}>×</button>
                  <div className="muted" style={{ position: 'absolute', bottom: 8, left: 10, color: '#fff', fontSize: 12, textShadow: '0 1px 3px rgba(0,0,0,.7)' }}>{storyFile?.name}</div>
                </div>
              ) : (
                <button type="button" onClick={() => storyInputRef.current?.click()}
                  style={{ width: '100%', padding: '36px 16px', borderRadius: 12, border: '2px dashed var(--border)', background: 'var(--bg-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
                  <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>Add photo or video</span>
                  <span className="muted" style={{ fontSize: 12 }}>Tap to choose from your device</span>
                </button>
              )}
              <div className="form-group">
                <input className="input" placeholder="Write a caption…" value={storyCaption} onChange={(e) => setStoryCaption(e.target.value)} />
              </div>
              <button className="btn" type="submit" disabled={busy || (!storyFile && !storyCaption.trim())} style={{ width: '100%' }}>
                {busy ? 'Sharing…' : 'Share to story'}
              </button>
              <div className="muted" style={{ fontSize: 11, textAlign: 'center', marginTop: 10 }}>Stories expire after 24 hours</div>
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
