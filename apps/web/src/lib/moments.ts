import { apiFetch } from './api';

// ---- Raw backend shapes (verified against social.service.ts POST_SELECT) ----
export interface RawPost {
  id: number;
  author_id: number;
  text_content: string | null;
  post_type: 'TEXT' | 'PHOTO' | 'VIDEO' | 'MIXED' | 'REPOST';
  visibility: 'PUBLIC' | 'FRIENDS' | 'PRIVATE';
  like_count: number;
  comment_count: number;
  share_count: number;
  created_at: string;
  updated_at?: string;
  author_username?: string;
  author_name?: string;
  author_avatar?: string | null;
  media_ids?: string | null; // CSV of media_files ids
  liked_by_me?: number;
  saved_by_me?: number;
}

export interface RawComment {
  id: number;
  post_id: number;
  user_id: number;
  parent_id?: number | null;
  text_content?: string;
  created_at: string;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
}

export interface FollowedUser {
  id: number;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  created_at?: string;
}

export interface RawStory {
  id: number;
  author_id: number;
  media_id?: number | null;
  caption?: string | null;
  visibility?: string;
  expires_at?: string;
  created_at: string;
  author_username?: string;
  author_name?: string;
  author_avatar?: string | null;
}

// ---- UI-facing mapped types ----
export interface Post {
  id: number;
  userId: number;
  text: string;
  postType: string;
  visibility: string;
  mediaIds: number[];
  createdAt: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  liked: boolean;
  saved: boolean;
  isPinned?: boolean;
  isArchived?: boolean;
  myReaction?: string | null;
  username?: string;
  displayName?: string;
  avatarUrl?: string | null;
}

export interface Story {
  id: number;
  userId: number;
  mediaId?: number | null;
  caption?: string;
  createdAt: string;
  expiresAt?: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string | null;
}

const csv = (s?: string | null) =>
  s ? s.split(',').map((x) => parseInt(x, 10)).filter((n) => !isNaN(n)) : [];

// backend stores avatar/media URLs as relative /api/... paths — resolve to API origin
export function resolveApiUrl(u?: string | null): string | undefined {
  if (!u) return undefined;
  if (u.startsWith('/')) {
    const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
    return `${base}${u}`;
  }
  return u;
}

export function mapPost(r: RawPost): Post {
  return {
    id: r.id,
    userId: r.author_id,
    text: r.text_content ?? '',
    postType: r.post_type,
    visibility: r.visibility,
    mediaIds: csv(r.media_ids),
    createdAt: r.created_at,
    likeCount: r.like_count ?? 0,
    commentCount: r.comment_count ?? 0,
    shareCount: r.share_count ?? 0,
    liked: !!r.liked_by_me || !!(r as any).my_reaction,
    saved: !!r.saved_by_me,
    isPinned: !!(r as any).is_pinned,
    isArchived: !!(r as any).is_archived,
    myReaction: (r as any).my_reaction ?? null,
    username: r.author_username,
    displayName: r.author_name,
    avatarUrl: resolveApiUrl(r.author_avatar),
  };
}

export function mapStory(r: RawStory): Story {
  return {
    id: r.id,
    userId: r.author_id,
    mediaId: r.media_id ?? null,
    caption: r.caption ?? undefined,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    username: r.author_username,
    displayName: r.author_name,
    avatarUrl: resolveApiUrl(r.author_avatar),
  };
}

// ---- Feed: cursor pagination (cursor = last post id, DESC) ----
export async function fetchFeed(cursor?: number, limit = 20): Promise<Post[]> {
  const q = new URLSearchParams({ limit: String(limit) });
  if (cursor) q.set('cursor', String(cursor));
  const rows = await apiFetch<RawPost[]>(`/posts/feed?${q}`);
  return (rows ?? []).map(mapPost);
}

export async function fetchArchivedPosts(limit = 50): Promise<Post[]> {
  const rows = await apiFetch<RawPost[]>(`/posts/archived?limit=${limit}`);
  return (rows ?? []).map(mapPost);
}

export async function fetchUserPosts(userId: number, limit = 20): Promise<Post[]> {
  const rows = await apiFetch<RawPost[]>(`/users/${userId}/posts?limit=${limit}`);
  return (rows ?? []).map(mapPost);
}

export async function fetchSavedPosts(limit = 20): Promise<Post[]> {
  const rows = await apiFetch<RawPost[]>(`/posts/saved?limit=${limit}`);
  return (rows ?? []).map(mapPost);
}

export async function fetchFollowing(): Promise<FollowedUser[]> {
  return apiFetch<FollowedUser[]>('/me/following') ?? [];
}

export async function followUser(userId: number) {
  return apiFetch(`/users/${userId}/follow`, { method: 'POST' });
}

export interface TrendingTag { tag: string; usage_count?: number; count?: number }
export async function fetchTrendingTags(): Promise<TrendingTag[]> {
  return apiFetch<TrendingTag[]>('/hashtags/trending') ?? [];
}
export async function fetchPostsByTag(tag: string, limit = 20): Promise<Post[]> {
  const rows = await apiFetch<RawPost[]>(`/hashtags/${encodeURIComponent(tag)}/posts?limit=${limit}`);
  return (rows ?? []).map(mapPost);
}

// ---- Upload: POST /media/upload, multipart field 'file' → { id, url, ... } ----
export interface UploadedMedia {
  id: number;
  url: string;
  mimeType: string;
  size: number;
}

export async function uploadMedia(file: File, purpose = 'POST'): Promise<UploadedMedia> {
  const form = new FormData();
  form.append('file', file);
  if (purpose) form.append('purpose', purpose);
  return apiFetch<UploadedMedia>('/media/upload', { method: 'POST', body: form });
}

// ---- Posts ----
export async function createPost(text: string, mediaIds: number[], visibility: string): Promise<unknown> {
  const postType = mediaIds.length > 1 ? 'MIXED' : mediaIds.length === 1 ? 'PHOTO' : 'TEXT';
  return apiFetch('/posts', {
    method: 'POST',
    body: JSON.stringify({ text: text || undefined, mediaIds, postType, visibility }),
  });
}

export async function deletePost(id: number) {
  return apiFetch(`/posts/${id}`, { method: 'DELETE' });
}

export async function toggleLike(id: number) {
  return apiFetch(`/posts/${id}/like`, { method: 'POST' });
}
export async function sharePost(id: number) {
  return apiFetch(`/posts/${id}/share`, { method: 'POST' });
}
export async function toggleSave(id: number) {
  return apiFetch(`/posts/${id}/save`, { method: 'POST' });
}

// ---- Comments: DTO { text, parentId? } ----
export async function fetchComments(postId: number): Promise<RawComment[]> {
  return apiFetch<RawComment[]>(`/posts/${postId}/comments`) ?? [];
}
export async function createComment(postId: number, text: string, parentId?: number) {
  return apiFetch(`/posts/${postId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text, parentId }),
  });
}
export async function deleteComment(id: number) {
  return apiFetch(`/comments/${id}`, { method: 'DELETE' });
}

// ---- Stories: JSON DTO { mediaId, caption, visibility } ----
export async function fetchStories(): Promise<Story[]> {
  const rows = await apiFetch<RawStory[]>('/stories');
  return (rows ?? []).map(mapStory);
}
export async function createStory(mediaId: number | null, caption: string, visibility = 'EVERYONE') {
  return apiFetch('/stories', {
    method: 'POST',
    body: JSON.stringify({ mediaId: mediaId ?? undefined, caption: caption || undefined, visibility }),
  });
}
export async function viewStory(id: number) {
  return apiFetch(`/stories/${id}/view`, { method: 'POST' });
}

// ---- Phase A: reactions, pin/archive, edit, follow, comments delete, discovery ----
export type Reaction = 'LIKE' | 'LOVE' | 'CARE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';
export const REACTION_EMOJI: Record<Reaction, string> = {
  LIKE: '👍', LOVE: '❤️', CARE: '🤗', HAHA: '😂', WOW: '😮', SAD: '😢', ANGRY: '😡',
};

export interface ReactionSummary {
  reactions?: { reaction: Reaction | string; count: number }[];
  total?: number;
  mine?: Reaction | string | null;
  [k: string]: unknown;
}
export async function fetchReactions(postId: number) { return apiFetch<ReactionSummary>(`/posts/${postId}/reactions`); }
export async function setReaction(postId: number, reaction: Reaction) { return apiFetch(`/posts/${postId}/react`, { method: 'POST', body: JSON.stringify({ reaction }) }); }
export async function clearReaction(postId: number) { return apiFetch(`/posts/${postId}/react`, { method: 'DELETE' }); }

export async function setPostFlag(postId: number, flag: 'pin' | 'archive', value: boolean) {
  return apiFetch(`/posts/${postId}/${flag}`, { method: 'POST', body: JSON.stringify({ value }) });
}
export async function permanentDeletePost(postId: number) { return apiFetch(`/posts/${postId}/permanent`, { method: 'DELETE' }); }
export async function editPost(postId: number, text: string, visibility?: string) {
  return apiFetch(`/posts/${postId}`, { method: 'PUT', body: JSON.stringify({ text, visibility }) });
}

export interface FollowStatus { following?: boolean; isFollowing?: boolean; [k: string]: unknown }
export async function followUserToggle(userId: number) { return apiFetch(`/users/${userId}/follow`, { method: 'POST' }); }
export async function fetchFollowers(userId: number) { return apiFetch(`/users/${userId}/followers`); }
export async function fetchUserFollowing(userId: number) { return apiFetch(`/users/${userId}/following`); }

export async function deleteCommentById(id: number) { return apiFetch(`/comments/${id}`, { method: 'DELETE' }); }

export interface SearchUser { id: number; username?: string; display_name?: string; avatar_url?: string | null; [k: string]: unknown }
export async function searchUsers(q: string, limit = 20) { return apiFetch<SearchUser[]>(`/users/search?q=${encodeURIComponent(q)}&limit=${limit}`); }
export async function fetchOnlineUsers(ids?: number[]) {
  const q = ids?.length ? `?ids=${ids.join(',')}` : '';
  return apiFetch(`/users/online${q}`);
}

export async function reactToStory(storyId: number, reaction: string) { return apiFetch(`/stories/${storyId}/react`, { method: 'POST', body: JSON.stringify({ reaction }) }); }
export async function fetchStoryReactions(storyId: number) { return apiFetch(`/stories/${storyId}/reactions`); }

// ---- Media signed/content URL for rendering ----
// /media/:id/content requires JWT (img tags can't send headers) → use /media/:id/sign for a URL.
export async function signMedia(id: number): Promise<string | null> {
  try {
    const r = await apiFetch<{ url?: string; signedUrl?: string }>(`/media/${id}/sign`);
    const u = r?.signedUrl ?? r?.url ?? null;
    if (!u) return null;
    // backend returns a relative /api/... path — resolve against the API origin
    if (u.startsWith('/')) {
      const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
      return `${base}${u}`;
    }
    return u;
  } catch {
    return null;
  }
}
