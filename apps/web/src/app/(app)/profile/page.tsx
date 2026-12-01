'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { apiFetch } from '@/lib/api';
import { Avatar, Badge, Empty, ErrorBox, PageHeader, SignedImage, Tabs, timeAgo } from '@/components/ui';
import { getSignedMediaUrl } from '@/components/ui';
import { Icon } from '@/components/icons';
import dynamic from 'next/dynamic';
import { focalStyle, parsePosition, type FocalPoint } from '@/components/photo-editor';
const PhotoEditor = dynamic(() => import('@/components/photo-editor').then((m) => m.PhotoEditor), { ssr: false });
import QRCode from 'qrcode';
import { EMOJI_CATEGORIES } from '@/lib/emojis';

interface Me {
  id: number;
  username: string | null;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  cover_position?: string | null;
  avatar_position?: string | null;
  is_verified?: number;
  phone: string | null;
  email: string | null;
  locale: string;
  status: string;
  roles: string[];
  created_at: string;
  last_seen_at: string | null;
  professional_mode?: number;
  professional_category?: string | null;
  profile_locked?: number;
  temp_avatar_active?: boolean;
  temp_avatar_expires_at?: string | null;
}

interface Album {
  id: number; title: string; description: string | null; coverMediaId: number | null;
  privacy: string; sortOrder: number; createdAt: string; photoCount: number;
}

interface ProfStats {
  posts: number; followers: number; following: number; friends: number;
  likesReceived: number; commentsReceived: number;
}

const menuItem: CSSProperties = { width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' };

const EXT_FORM_DEFAULTS: Record<string, string> = {
  dateOfBirth: '', gender: '', country: '', city: '',
  profession: '', education: '', website: '', interests: '',
  relationshipStatus: '', customStatus: '', profileTheme: 'default',
  phoneVisibility: 'FRIENDS', birthdayVisibility: 'FRIENDS', friendsVisibility: 'FRIENDS',
  socialLinks: '{}',
};

export default function ProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ displayName: '', firstName: '', lastName: '', username: '', bio: '', locale: 'bn' });
  const [msg, setMsg] = useState('');
  const [verif, setVerif] = useState<{ verified: boolean; requests: { id: number; type: string; status: string; createdAt: string }[] } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [verifBusy, setVerifBusy] = useState(false);
  const [verifError, setVerifError] = useState<unknown>(null);
  const [ext, setExt] = useState<any>(null);
  const [extForm, setExtForm] = useState<Record<string, string>>(EXT_FORM_DEFAULTS);
  const [photoHistory, setPhotoHistory] = useState<{ id: number; mediaId: number; setAt: string }[]>([]);
  const [featured, setFeatured] = useState<{ id: number; itemType: string; itemId: number; sortOrder: number }[]>([]);
  const [featForm, setFeatForm] = useState({ itemType: 'POST', itemId: '' });
  const [viewer, setViewer] = useState<string | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // photo management state
  const [coverMenu, setCoverMenu] = useState(false);
  const [avatarMenu, setAvatarMenu] = useState(false);
  const [editor, setEditor] = useState<{ kind: 'cover' | 'avatar'; src: string; ownUrl: boolean; initial: FocalPoint | null } | null>(null);
  const [editorFile, setEditorFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<null | 'cover' | 'avatar'>(null);
  const [profileTab, setProfileTab] = useState<'posts' | 'about' | 'friends' | 'photos' | 'videos'>('posts');
  const [tabPosts, setTabPosts] = useState<any[] | null>(null);
  const [tabFriends, setTabFriends] = useState<any[] | null>(null);
  const [socialCounts, setSocialCounts] = useState<{ followers: number; following: number } | null>(null);
  const [followersList, setFollowersList] = useState<any[] | null>(null);
  const [followingList, setFollowingList] = useState<any[] | null>(null);
  const [socialPanel, setSocialPanel] = useState<'followers' | 'following' | null>(null);
  const [ownerMenu, setOwnerMenu] = useState(false);
  const [tempAvatarHours, setTempAvatarHours] = useState<number | null>(null);
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [albumDetail, setAlbumDetail] = useState<any | null>(null);
  const [albumBusy, setAlbumBusy] = useState(false);
  const [profStats, setProfStats] = useState<ProfStats | null>(null);
  const [unameCheck, setUnameCheck] = useState<{ available?: boolean; reason?: string; username?: string } | null>(null);
  const [friendFilter, setFriendFilter] = useState('ALL');
  const [friendSearch, setFriendSearch] = useState('');
  const [postText, setPostText] = useState('');
  const [postVis, setPostVis] = useState<'PUBLIC' | 'FRIENDS' | 'PRIVATE'>('PUBLIC');
  const [postBusy, setPostBusy] = useState(false);
  const [postMedia, setPostMedia] = useState<{ id: number; preview: string }[]>([]);
  const [postFileRef, setPostFileRef] = useState<HTMLInputElement | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [commentsFor, setCommentsFor] = useState<number | null>(null);
  const [comments, setComments] = useState<Record<number, any[]>>({});
  const [commentText, setCommentText] = useState('');
  const [rxPicker, setRxPicker] = useState<number | null>(null);
  const [postRx, setPostRx] = useState<Record<number, { total: number; breakdown: Record<string, number>; myReaction: string | null }>>({});
  const [postMenu, setPostMenu] = useState<number | null>(null);
  const [editingPost, setEditingPost] = useState<{ id: number; text: string } | null>(null);
  const [replyTo, setReplyTo] = useState<{ postId: number; commentId: number; name: string } | null>(null);
  const [visiblePosts, setVisiblePosts] = useState(8);
  const postsSentinelRef = useRef<HTMLDivElement | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [shareMenu, setShareMenu] = useState<number | null>(null);
  const [shareConvs, setShareConvs] = useState<any[] | null>(null);
  const [shareConvFor, setShareConvFor] = useState<number | null>(null);
  const [shareMsg, setShareMsg] = useState('');
  const postTextRef = useRef<HTMLTextAreaElement | null>(null);
  const rxCloseTimer = useRef<number | null>(null);

  function load() {
    apiFetch<Me>('/users/me').then((u) => {
      setMe(u);
      setForm({
        displayName: u.display_name ?? '', firstName: u.first_name ?? '', lastName: u.last_name ?? '',
        username: u.username ?? '', bio: u.bio ?? '', locale: u.locale ?? 'bn',
      });
      apiFetch<any[]>(`/users/${u.id}/followers`).then((f) => {
        const items = Array.isArray(f) ? f : [];
        setFollowersList(items);
        setSocialCounts((s) => ({ followers: items.length, following: s?.following ?? 0 }));
      }).catch(() => {});
      apiFetch<any[]>(`/users/${u.id}/following`).then((f) => {
        const items = Array.isArray(f) ? f : [];
        setFollowingList(items);
        setSocialCounts((s) => ({ followers: s?.followers ?? 0, following: items.length }));
      }).catch(() => {});
      if (profileTab === 'posts' && tabPosts === null) {
        apiFetch<any[]>(`/users/${u.id}/posts`).then(setTabPosts).catch(() => setTabPosts([]));
      }
    }).catch(() => {});
    apiFetch<{ verified: boolean; requests: { id: number; type: string; status: string; createdAt: string }[] }>('/users/me/verification')
      .then(setVerif).catch(() => {});
    apiFetch<{ payload?: string; url?: string }>('/users/me/qr')
      .then(async (r) => {
        const payload = r.payload ?? r.url ?? `nexbd://user/${me?.id}`;
        setQrDataUrl(await QRCode.toDataURL(payload, { width: 120, margin: 1 }));
      }).catch(() => {});
    apiFetch<{ profile: any; completionPercent: number }>('/users/me/profile-full')
      .then((r) => {
        setExt(r);
        const p = r.profile ?? {};
        let interestsStr = '';
        try { interestsStr = Array.isArray(JSON.parse(p.interests ?? '[]')) ? JSON.parse(p.interests).join(', ') : String(p.interests ?? ''); } catch { interestsStr = String(p.interests ?? ''); }
        setExtForm({
          ...EXT_FORM_DEFAULTS,
          dateOfBirth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
          gender: p.gender ?? '', country: p.country ?? '', city: p.city ?? '',
          profession: p.profession ?? '', education: p.education ?? '', website: p.website ?? '',
          interests: interestsStr, relationshipStatus: p.relationship_status ?? '',
          customStatus: p.custom_status ?? '', profileTheme: p.profile_theme ?? 'default',
          phoneVisibility: p.phone_visibility ?? 'FRIENDS',
          birthdayVisibility: p.birthday_visibility ?? 'FRIENDS',
          friendsVisibility: p.friends_visibility ?? 'FRIENDS',
          socialLinks: p.social_links ?? '{}',
        });
      }).catch(() => {});
    apiFetch<{ id: number; mediaId: number; setAt: string }[]>('/users/me/photo-history')
      .then(setPhotoHistory).catch(() => {});
    apiFetch<{ id: number; itemType: string; itemId: number; sortOrder: number }[]>('/users/me/featured')
      .then(setFeatured).catch(() => {});
    apiFetch<any[]>('/friends').then(setTabFriends).catch(() => {});
    apiFetch<Album[]>('/media/albums/me').then(setAlbums).catch(() => setAlbums([]));
    apiFetch<ProfStats>('/users/me/professional/stats').then(setProfStats).catch(() => {});
  }
  useEffect(load, []);

  // Virtualized posts: render in chunks as the sentinel scrolls into view.
  useEffect(() => {
    const el = postsSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setVisiblePosts((v) => Math.min(v + 8, tabPosts?.length ?? v));
      }
    }, { rootMargin: '400px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [tabPosts, profileTab]);

  async function requestVerification() {
    setVerifBusy(true); setVerifError(null);
    try {
      await apiFetch('/users/me/verify', { method: 'POST', body: JSON.stringify({ type: 'PROFILE' }) });
      load();
    } catch (e) { setVerifError(e); }
    finally { setVerifBusy(false); }
  }

  const [saving, setSaving] = useState(false);
  async function save() {
    if (saving) return;
    setSaving(true); setMsg('');
    try {
      await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify(form) });
      setEditing(false);
      setMsg('Saved.');
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function removePhoto() {
    try {
      await apiFetch('/users/me/avatar', { method: 'DELETE' });
      await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify({ avatarPosition: null }) }).catch(() => {});
      setMsg('Photo removed.');
      load();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function removeCover() {
    try {
      await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify({ coverUrl: null, coverPosition: null }) });
      setMsg('Cover photo removed.');
      load();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  // ---- photo upload with real progress (XHR for upload.onprogress) ----
  function uploadMedia(file: File, purpose: string, onPct: (n: number) => void): Promise<{ id: number }> {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('purpose', purpose);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}/media/upload`);
      xhr.setRequestHeader('Authorization', `Bearer ${localStorage.getItem('nexbd_access')}`);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(json.data ?? json);
          else reject(new Error(json?.error?.message ?? 'Upload failed'));
        } catch { reject(new Error('Upload failed')); }
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(fd);
    });
  }

  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

  function validatePhoto(file: File): string | null {
    if (!PHOTO_TYPES.includes(file.type)) return 'Only JPG, PNG or WebP images are allowed.';
    if (file.size > MAX_PHOTO_BYTES) return 'Image must be 15 MB or smaller.';
    return null;
  }

  function pickPhoto(kind: 'cover' | 'avatar', file: File | undefined) {
    if (!file) return;
    const err = validatePhoto(file);
    if (err) { setMsg(err); return; }
    setMsg('');
    const url = URL.createObjectURL(file);
    setEditorFile(file);
    setEditor({
      kind, src: url, ownUrl: true,
      initial: kind === 'cover' ? parsePosition(me?.cover_position) : parsePosition(me?.avatar_position),
    });
  }

  async function repositionPhoto(kind: 'cover' | 'avatar') {
    const raw = kind === 'cover' ? me?.cover_url : me?.avatar_url;
    if (!raw) return;
    const signed = await getSignedMediaUrl(raw);
    if (!signed) { setMsg('Could not load current photo.'); return; }
    setEditorFile(null);
    setEditor({
      kind, src: signed, ownUrl: false,
      initial: kind === 'cover' ? parsePosition(me?.cover_position) : parsePosition(me?.avatar_position),
    });
  }

  function closeEditor() {
    if (editor?.ownUrl) URL.revokeObjectURL(editor.src);
    setEditor(null); setEditorFile(null); setUploadPct(null);
  }

  async function saveEditor(f: FocalPoint) {
    if (!editor) return;
    const pos = `${f.x},${f.y},${f.z}`;
    try {
      if (editor.kind === 'cover') {
        let mediaUrl = me?.cover_url ?? null;
        if (editorFile) {
          setUploadPct(0);
          const up = await uploadMedia(editorFile, 'COVER', setUploadPct);
          mediaUrl = `/api/media/${up.id}/content`;
        }
        await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify({ coverUrl: mediaUrl, coverPosition: pos }) });
        setMsg('Cover photo saved.');
      } else {
        if (editorFile) {
          setUploadPct(0);
          const up = await uploadMedia(editorFile, 'PROFILE_PHOTO', setUploadPct);
          if (tempAvatarHours) {
            // Temporary avatar: avatar_url stays untouched → auto-restore on expiry.
            await apiFetch('/users/me/avatar/temp', {
              method: 'POST',
              body: JSON.stringify({ mediaId: up.id, ttlHours: tempAvatarHours }),
            });
            setTempAvatarHours(null);
          } else {
            await apiFetch('/users/me/avatar', { method: 'POST', body: JSON.stringify({ mediaId: up.id }) });
          }
        }
        await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify({ avatarPosition: pos }) });
        setMsg('Profile photo saved.');
      }
      closeEditor();
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed');
    } finally { setUploadPct(null); }
  }

  async function addFeaturedItem() {
    const itemId = parseInt(featForm.itemId, 10);
    if (!itemId) return;
    try {
      await apiFetch('/users/me/featured', { method: 'POST', body: JSON.stringify({ itemType: featForm.itemType, itemId }) });
      setFeatForm({ ...featForm, itemId: '' });
      const f = await apiFetch<typeof featured>('/users/me/featured');
      setFeatured(f);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function removeFeaturedItem(itemType: string, itemId: number) {
    try {
      await apiFetch(`/users/me/featured/${itemType}/${itemId}`, { method: 'DELETE' });
      setFeatured((prev) => prev.filter((f) => !(f.itemType === itemType && f.itemId === itemId)));
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function saveExtended() {
    setMsg('');
    try {
      const payload: Record<string, string | null> = { ...extForm };
      // interests is stored as a JSON array server-side
      payload.interests = JSON.stringify(
        extForm.interests.split(',').map((s) => s.trim()).filter(Boolean));
      try { JSON.parse(payload.socialLinks || '{}'); } catch { setMsg('Social links must be valid JSON'); return; }
      // Empty strings fail backend validators (@IsIn/@IsUrl skip only null/undefined)
      // and would also be stored as '' instead of clearing the column — send null.
      for (const k of Object.keys(payload)) {
        if (payload[k] === '') {
          payload[k] = k === 'socialLinks' ? '{}' : k === 'interests' ? '[]' : null;
        }
      }
      await apiFetch('/users/me/profile-full', { method: 'PUT', body: JSON.stringify(payload) });
      setMsg('Profile details saved.');
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed');
    }
  }

  // ---------- owner actions ----------
  const profileUrl = () => `${typeof window !== 'undefined' ? window.location.origin : ''}/u/${me?.username ?? me?.id}`;

  async function copyProfileLink() {
    try { await navigator.clipboard.writeText(profileUrl()); setMsg('Profile link copied.'); }
    catch { setMsg(profileUrl()); }
  }

  async function shareProfile() {
    const url = profileUrl();
    if (navigator.share) {
      try { await navigator.share({ title: me?.display_name ?? 'Profile', url }); return; } catch { /* user cancelled */ }
    }
    await copyProfileLink();
  }

  async function toggleLock() {
    try {
      await apiFetch('/users/me/profile-lock', { method: 'PUT', body: JSON.stringify({ locked: !me?.profile_locked }) });
      setMsg(me?.profile_locked ? 'Profile unlocked.' : 'Profile locked — only friends can view full profile.');
      load();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function toggleProfessional() {
    const enabling = !me?.professional_mode;
    const category = enabling ? (window.prompt('Professional category (e.g. Creator, Business, Public Figure):') ?? undefined) : undefined;
    try {
      await apiFetch('/users/me/professional', { method: 'PUT', body: JSON.stringify({ enabled: enabling, category }) });
      setMsg(enabling ? 'Professional mode enabled.' : 'Professional mode disabled.');
      load();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  // ---------- albums ----------
  async function openAlbum(id: number) {
    try { setAlbumDetail(await apiFetch(`/media/albums/${id}`)); }
    catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function createAlbum() {
    const title = window.prompt('Album title:');
    if (!title?.trim()) return;
    setAlbumBusy(true);
    try {
      await apiFetch('/media/albums', { method: 'POST', body: JSON.stringify({ title: title.trim(), privacy: 'FRIENDS' }) });
      setAlbums(await apiFetch<Album[]>('/media/albums/me'));
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
    finally { setAlbumBusy(false); }
  }

  async function deleteAlbum(id: number) {
    if (!window.confirm('Delete this album and remove its photos from it?')) return;
    try {
      await apiFetch(`/media/albums/${id}`, { method: 'DELETE' });
      setAlbums((await apiFetch<Album[]>('/media/albums/me')));
      if (albumDetail?.id === id) setAlbumDetail(null);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function uploadToAlbum(albumId: number, files: FileList | null) {
    if (!files?.length) return;
    setAlbumBusy(true);
    try {
      const ids: number[] = [];
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', f);
        fd.append('purpose', 'ALBUM');
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}/media/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${localStorage.getItem('nexbd_access')}` },
          body: fd,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? 'Upload failed');
        ids.push((json.data ?? json).id);
      }
      await apiFetch(`/media/albums/${albumId}/photos`, { method: 'POST', body: JSON.stringify({ mediaIds: ids }) });
      setAlbumDetail(await apiFetch(`/media/albums/${albumId}`));
      setAlbums(await apiFetch<Album[]>('/media/albums/me'));
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Upload failed'); }
    finally { setAlbumBusy(false); }
  }

  async function removeAlbumPhoto(photoId: number) {
    if (!albumDetail) return;
    try {
      await apiFetch(`/media/albums/${albumDetail.id}/photos/${photoId}`, { method: 'DELETE' });
      setAlbumDetail(await apiFetch(`/media/albums/${albumDetail.id}`));
      setAlbums(await apiFetch<Album[]>('/media/albums/me'));
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  // ---------- posts ----------
  function refreshPosts() {
    if (me) apiFetch<any[]>(`/users/${me.id}/posts`).then(setTabPosts).catch(() => {});
  }

  async function publishPost() {
    if (!postText.trim() && postMedia.length === 0) return;
    setPostBusy(true); setMsg('');
    try {
      await apiFetch('/posts', {
        method: 'POST',
        body: JSON.stringify({
          text: postText.trim() || undefined,
          mediaIds: postMedia.map((m) => m.id),
          visibility: postVis,
        }),
      });
      setPostText(''); setPostMedia([]); setPostVis('PUBLIC'); setPostModalOpen(false);
      refreshPosts();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Post failed'); }
    finally { setPostBusy(false); }
  }

  async function onPostFiles(files: FileList | null) {
    if (!files?.length) return;
    const added: { id: number; preview: string }[] = [];
    for (const f of Array.from(files).slice(0, 10)) {
      try {
        setUploadPct(0);
        const up = await uploadMedia(f, 'POST', setUploadPct);
        added.push({ id: up.id, preview: URL.createObjectURL(f) });
      } catch (err) { setMsg(err instanceof Error ? err.message : 'Upload failed'); }
    }
    setUploadPct(null);
    setPostMedia((prev) => [...prev, ...added].slice(0, 10));
  }

  function postLink(p: any) {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/u/${me?.username ?? me?.id}#post-${p.id}`;
  }

  async function doSharePost(p: any) {
    try { await apiFetch(`/posts/${p.id}/share`, { method: 'POST' }); } catch { /* share count is best-effort */ }
  }

  async function copyPostLink(p: any) {
    await doSharePost(p);
    try { await navigator.clipboard.writeText(postLink(p)); setMsg('Post link copied.'); }
    catch { setMsg(postLink(p)); }
  }

  async function nativeSharePost(p: any) {
    await doSharePost(p);
    const text = p.text_content ? `${p.text_content}\n${postLink(p)}` : postLink(p);
    if (navigator.share) {
      try { await navigator.share({ title: 'NexBD post', text }); return; } catch { /* cancelled */ }
    }
    try { await navigator.clipboard.writeText(text); setMsg('Post link copied.'); }
    catch { setMsg(postLink(p)); }
  }

  async function openShareChat(p: any) {
    setShareConvFor(p.id);
    if (shareConvs === null) {
      try { setShareConvs(await apiFetch<any[]>('/chat/conversations')); }
      catch { setShareConvs([]); }
    }
  }

  async function sendPostToChat(p: any, convId: number) {
    const text = p.text_content ? `${p.text_content}\n${postLink(p)}` : `Shared a post\n${postLink(p)}`;
    await apiFetch(`/chat/conversations/${convId}/messages`, {
      method: 'POST', body: JSON.stringify({ msgType: 'TEXT', content: text }),
    });
    await doSharePost(p);
    setShareConvFor(null); setShareMenu(null);
    setMsg('Post sent to chat.');
  }

  async function togglePostLike(p: any) {
    try {
      await apiFetch(`/posts/${p.id}/like`, { method: 'POST' });
      setTabPosts((prev) => prev?.map((x) => x.id === p.id
        ? { ...x, liked_by_me: x.liked_by_me ? 0 : 1, like_count: (x.like_count ?? 0) + (x.liked_by_me ? -1 : 1) }
        : x) ?? prev);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function togglePostSave(p: any) {
    try {
      await apiFetch(`/posts/${p.id}/save`, { method: 'POST' });
      setTabPosts((prev) => prev?.map((x) => x.id === p.id ? { ...x, saved_by_me: x.saved_by_me ? 0 : 1 } : x) ?? prev);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function deletePost(p: any) {
    if (!window.confirm('Delete this post?')) return;
    try {
      await apiFetch(`/posts/${p.id}`, { method: 'DELETE' });
      setTabPosts((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function loadComments(postId: number) {
    try {
      const list = await apiFetch<any[]>(`/posts/${postId}/comments`);
      setComments((c) => ({ ...c, [postId]: Array.isArray(list) ? list : [] }));
    } catch { setComments((c) => ({ ...c, [postId]: [] })); }
  }

  function toggleComments(p: any) {
    if (commentsFor === p.id) { setCommentsFor(null); return; }
    setCommentsFor(p.id); setCommentText('');
    if (!comments[p.id]) loadComments(p.id);
  }

  async function addComment(postId: number) {
    const text = commentText.trim();
    if (!text) return;
    try {
      await apiFetch(`/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text, parentId: replyTo?.postId === postId ? replyTo.commentId : undefined }),
      });
      setCommentText(''); setReplyTo(null);
      await loadComments(postId);
      refreshPosts();
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Comment failed'); }
  }

  const RX: { key: string; emoji: string; label: string }[] = [
    { key: 'LIKE', emoji: '👍', label: 'Like' }, { key: 'LOVE', emoji: '❤️', label: 'Love' },
    { key: 'CARE', emoji: '🤗', label: 'Care' }, { key: 'HAHA', emoji: '😆', label: 'Haha' },
    { key: 'WOW', emoji: '😮', label: 'Wow' }, { key: 'SAD', emoji: '😢', label: 'Sad' },
    { key: 'ANGRY', emoji: '😡', label: 'Angry' },
  ];

  async function react(p: any, reaction: string) {
    const cur = postRx[p.id]?.myReaction;
    try {
      const summary = cur === reaction
        ? await apiFetch<{ total: number; breakdown: Record<string, number>; myReaction: string | null }>(`/posts/${p.id}/react`, { method: 'DELETE' })
        : await apiFetch<{ total: number; breakdown: Record<string, number>; myReaction: string | null }>(`/posts/${p.id}/react`, { method: 'POST', body: JSON.stringify({ reaction }) });
      setPostRx((m) => ({ ...m, [p.id]: summary }));
      setTabPosts((prev) => prev?.map((x) => x.id === p.id ? { ...x, like_count: summary.total } : x) ?? prev);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Reaction failed'); }
    setRxPicker(null);
  }

  async function postAction(p: any, action: 'pin' | 'archive', value: boolean) {
    try {
      await apiFetch(`/posts/${p.id}/${action}`, { method: 'POST', body: JSON.stringify({ value }) });
      setPostMenu(null);
      if (action === 'archive' && value) {
        setTabPosts((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
        setMsg('Post archived.');
      } else {
        refreshPosts();
        setMsg(action === 'pin' ? (value ? 'Post pinned.' : 'Post unpinned.') : 'Post restored to timeline.');
      }
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Failed'); }
  }

  async function saveEditPost() {
    if (!editingPost) return;
    try {
      await apiFetch(`/posts/${editingPost.id}`, { method: 'PUT', body: JSON.stringify({ text: editingPost.text }) });
      setEditingPost(null); refreshPosts(); setMsg('Post updated.');
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Edit failed'); }
  }

  async function permanentDelete(p: any) {
    if (!window.confirm('Permanently delete this post? This cannot be undone.')) return;
    try {
      await apiFetch(`/posts/${p.id}/permanent`, { method: 'DELETE' });
      setTabPosts((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
      setMsg('Post permanently deleted.');
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Delete failed'); }
  }

  // ---------- username availability (debounced) ----------
  useEffect(() => {
    const u = form.username.trim();
    if (!u || u === me?.username) { setUnameCheck(null); return; }
    const t = setTimeout(() => {
      apiFetch<{ available: boolean; reason?: string }>(`/users/check-username?username=${encodeURIComponent(u)}`)
        .then(setUnameCheck).catch(() => setUnameCheck(null));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.username]);

  if (!me) return <div className="muted">Loading…</div>;

  const renderIntroCard = () => (
    <div className="card intro-card" style={{ padding: '14px 16px' }}>
      <div className="section-title" style={{ marginBottom: 6 }}>Intro</div>
      {ext?.profile?.custom_status && (
        <div className="intro-row"><Icon name="chat" size={15} /><span className="val">{ext.profile.custom_status}</span></div>
      )}
      {ext?.profile?.profession && (
        <div className="intro-row"><Icon name="briefcase" size={15} />Work<span className="val">{ext.profile.profession}</span></div>
      )}
      {ext?.profile?.education && (
        <div className="intro-row"><Icon name="cap" size={15} />Education<span className="val">{ext.profile.education}</span></div>
      )}
      {ext?.profile?.city && (
        <div className="intro-row"><Icon name="pinmap" size={15} />Lives in<span className="val">{ext.profile.city}</span></div>
      )}
      {ext?.profile?.country && ext.profile.country !== ext.profile.city && (
        <div className="intro-row"><Icon name="globe" size={15} />From<span className="val">{ext.profile.country}</span></div>
      )}
      {ext?.profile?.relationship_status && (
        <div className="intro-row"><Icon name="heart" size={15} />Relationship<span className="val">{ext.profile.relationship_status}</span></div>
      )}
      {ext?.profile?.website && (
        <div className="intro-row"><Icon name="globe" size={15} />Website
          <a className="val" href={ext.profile.website} target="_blank" rel="noreferrer">{ext.profile.website.replace(/^https?:\/\//, '')}</a></div>
      )}
      <div className="intro-row" style={{ borderTop: '1px solid var(--divider)', marginTop: 8, paddingTop: 10 }}>
        <Icon name="users" size={15} />Friends
        <button className="stat-link" style={{ marginLeft: 'auto' }} onClick={() => setProfileTab('friends')}>
          <strong>{tabFriends?.length ?? '—'}</strong> View
        </button>
      </div>
      <button className="btn sm secondary" style={{ width: '100%', marginTop: 10 }} onClick={() => setProfileTab('about')}>
        Edit intro details
      </button>
    </div>
  );

  return (
    <div>
      <PageHeader title="Profile">
        <button className="btn secondary" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : 'Edit'}</button>
      </PageHeader>
      <div className="card" style={{ marginBottom: 16, padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', aspectRatio: '640 / 200', background: 'var(--border)' }}>
          {me.cover_url
            ? <SignedImage media={me.cover_url} alt="cover" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...focalStyle(me.cover_position) }} />
            : <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(120deg, var(--brand-light), #d8efe4)' }} />}
          <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
            onChange={(e) => { pickPhoto('cover', e.target.files?.[0]); e.target.value = ''; }} />
          <div style={{ position: 'absolute', right: 12, bottom: 12 }}>
            <button className="btn sm" title="Cover photo options"
              style={{ background: 'rgba(255,255,255,.92)', color: 'var(--ink)', boxShadow: 'var(--shadow-1)' }}
              onClick={() => setCoverMenu((v) => !v)}>
              <Icon name="camera" size={14} className="inline-ic" /> {me.cover_url ? 'Cover' : 'Add cover'}
            </button>
            {coverMenu && (
              <div className="menu-pop" style={{ position: 'absolute', right: 0, bottom: '110%', width: 200, padding: 6, zIndex: 20 }}>
                <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                  onClick={() => { setCoverMenu(false); coverRef.current?.click(); }}>
                  <Icon name="imageplus" size={15} className="inline-ic" /> {me.cover_url ? 'Change cover photo' : 'Upload cover photo'}
                </button>
                {me.cover_url && (
                  <>
                    <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => { setCoverMenu(false); repositionPhoto('cover'); }}>
                      <Icon name="refresh" size={15} className="inline-ic" /> Reposition
                    </button>
                    <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--danger, #c0392b)' }}
                      onClick={() => { setCoverMenu(false); setConfirmRemove('cover'); }}>
                      <Icon name="trash" size={15} className="inline-ic" /> Remove cover
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', marginTop: -36, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-block', position: 'relative' }}>
              <Avatar name={me.display_name} src={me.avatar_url} size="xl" ring className="" />
              <button
                title={me.avatar_url ? 'Profile photo options' : 'Set profile photo'}
                aria-label={me.avatar_url ? 'Profile photo options' : 'Set profile photo'}
                onClick={(e) => { e.stopPropagation(); setAvatarMenu((v) => !v); }}
                style={{
                  position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: '50%',
                  border: '2px solid var(--surface)', background: 'var(--brand)', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  boxShadow: 'var(--shadow-1)', padding: 0,
                }}>
                <Icon name="camera" size={14} />
              </button>
              {avatarMenu && (
                <div className="menu-pop" style={{ position: 'absolute', left: 0, top: '110%', width: 210, padding: 6, zIndex: 20 }}
                  onClick={(e) => e.stopPropagation()}>
                  <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                    onClick={() => { setAvatarMenu(false); fileRef.current?.click(); }}>
                    <Icon name="imageplus" size={15} className="inline-ic" /> {me.avatar_url ? 'Change photo' : 'Set photo'}
                  </button>
                  {me.avatar_url && me.temp_avatar_active && (
                    <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                      onClick={async () => { setAvatarMenu(false); await apiFetch('/users/me/avatar/temp', { method: 'DELETE' }); load(); setMsg('Temporary photo cleared.'); }}>
                      <Icon name="refresh" size={15} className="inline-ic" /> Restore previous photo
                    </button>
                  )}
                  <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0', padding: '4px 8px', fontSize: 11, color: 'var(--muted)' }}>Temporary photo</div>
                  {[[1, '1 hour'], [24, '1 day'], [168, '1 week']].map(([h, label]) => (
                    <button key={h} className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => { setTempAvatarHours(h as number); setAvatarMenu(false); fileRef.current?.click(); }}>
                      <Icon name="clock" size={15} className="inline-ic" /> {label as string}
                    </button>
                  ))}
                  {me.avatar_url && (
                    <>
                      <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                        onClick={() => { setAvatarMenu(false); setViewer(me.avatar_url); }}>
                        <Icon name="eye" size={15} className="inline-ic" /> View photo
                      </button>
                      <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                        onClick={() => { setAvatarMenu(false); repositionPhoto('avatar'); }}>
                        <Icon name="refresh" size={15} className="inline-ic" /> Reposition
                      </button>
                      <button className="list-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--danger, #c0392b)' }}
                        onClick={() => { setAvatarMenu(false); setConfirmRemove('avatar'); }}>
                        <Icon name="trash" size={15} className="inline-ic" /> Remove photo
                      </button>
                    </>
                  )}
                </div>
              )}
            </span>
            <div className="grow" style={{ paddingBottom: 4, minWidth: 180 }}>
              <h3 style={{ margin: 0, fontSize: 'var(--fs-xl)', display: 'flex', alignItems: 'center', gap: 6 }}>
                {me.display_name || '—'}
                {!!me.is_verified && <Icon name="checkcircle" size={18} style={{ color: 'var(--brand)' }} />}
              </h3>
              <div className="muted">@{me.username}</div>
            </div>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', paddingBottom: 4, flexWrap: 'wrap' }}>
              <button className="stat-link" onClick={() => setProfileTab('friends')} title="View friends">
                <strong>{tabFriends?.length ?? '—'}</strong> Friends
              </button>
              <button className="stat-link"
                onClick={() => setSocialPanel((v) => v === 'followers' ? null : 'followers')} title="View followers">
                <strong>{socialCounts?.followers ?? '—'}</strong> Followers
              </button>
              <button className="stat-link"
                onClick={() => setSocialPanel((v) => v === 'following' ? null : 'following')} title="View following">
                <strong>{socialCounts?.following ?? '—'}</strong> Following
              </button>
              {!!me.professional_mode && (
                <Badge tone="ok">{me.professional_category || 'Professional'}</Badge>
              )}
              {!!me.profile_locked && (
                <Badge tone="muted"><Icon name="lock" size={11} className="inline-ic" /> Locked</Badge>
              )}
              <button className="btn" onClick={() => { window.location.href = '/moments'; }} title="Add to story">
                <Icon name="camera" size={14} className="inline-ic" /> Story
              </button>
              <button className="btn secondary" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : 'Edit profile'}</button>
              <span style={{ position: 'relative' }}>
                <button className="btn secondary" title="More options" aria-label="Profile options"
                  onClick={() => setOwnerMenu((v) => !v)}>
                  <Icon name="more" size={16} />
                </button>
                {ownerMenu && (
                  <div className="menu-pop" style={{ right: 0, top: '110%', width: 230, padding: 6, zIndex: 30 }}>
                    {me.username && (
                      <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); window.location.href = `/u/${me.username}`; }}>
                        <Icon name="eye" size={15} className="inline-ic" /> View as visitor
                      </button>
                    )}
                    <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); copyProfileLink(); }}>
                      <Icon name="copy" size={15} className="inline-ic" /> Copy profile link
                    </button>
                    <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); shareProfile(); }}>
                      <Icon name="share" size={15} className="inline-ic" /> Share profile
                    </button>
                    <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); toggleLock(); }}>
                      <Icon name={me.profile_locked ? 'unlock' : 'lock'} size={15} className="inline-ic" />
                      {me.profile_locked ? 'Unlock profile' : 'Lock profile'}
                    </button>
                    <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); toggleProfessional(); }}>
                      <Icon name="briefcase" size={15} className="inline-ic" />
                      {me.professional_mode ? 'Disable professional mode' : 'Enable professional mode'}
                    </button>
                    {qrDataUrl && (
                      <button className="list-item" style={menuItem} onClick={() => { setOwnerMenu(false); document.getElementById('profile-qr')?.scrollIntoView({ behavior: 'smooth' }); }}>
                        <Icon name="grid" size={15} className="inline-ic" /> Show QR code
                      </button>
                    )}
                  </div>
                )}
              </span>
            </div>
          </div>
        {me.bio && <p className="profile-bio">{me.bio}</p>}
        <div className="profile-meta">
          {ext?.profile?.city && <span className="meta-item"><Icon name="pinmap" size={13} />{ext.profile.city}</span>}
          {me.phone && <span className="meta-item"><Icon name="phone" size={13} />{me.phone}</span>}
          <span className="meta-item"><Icon name="calendar" size={13} />Joined {me.created_at ? new Date(me.created_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }) : ''}</span>
          {ext?.profile?.website && (
            <a className="meta-item" href={ext.profile.website} target="_blank" rel="noreferrer">
              <Icon name="globe" size={13} />{ext.profile.website.replace(/^https?:\/\//, '')}
            </a>
          )}
        </div>
        {ext && (
          <div className="profile-progress">
            <div className="bar"><div style={{ width: `${ext.completionPercent}%` }} /></div>
            <div className="label"><span>Profile strength</span><span>{ext.completionPercent}%</span></div>
          </div>
        )}
        </div>
      </div>

      {socialPanel && (
        <div className="card" style={{ marginBottom: 14, padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong style={{ fontSize: 14 }}>{socialPanel === 'followers' ? 'Followers' : 'Following'}</strong>
            <button className="btn sm btn-ghost" onClick={() => setSocialPanel(null)}>Close</button>
          </div>
          {(socialPanel === 'followers' ? followersList : followingList) === null && <div className="muted">Loading…</div>}
          {(socialPanel === 'followers' ? followersList : followingList)?.length === 0 && <Empty>No {socialPanel} yet.</Empty>}
          {(socialPanel === 'followers' ? followersList : followingList)?.map((u: any) => (
            <div className="list-item" key={u.id} style={{ padding: '6px 0' }}>
              <Avatar name={u.display_name || u.username} src={u.avatar_url} size="sm" />
              <div className="who">
                <div className="name">{u.display_name || u.username}</div>
                <div className="sub">@{u.username}</div>
              </div>
              {u.username && <button className="btn sm secondary" onClick={() => { window.location.href = `/u/${u.username}`; }}>View</button>}
            </div>
          ))}
        </div>
      )}

      <Tabs tabs={[
        { id: 'posts', label: 'Posts' },
        { id: 'about', label: 'About' },
        { id: 'friends', label: 'Friends' },
        { id: 'photos', label: 'Photos' },
        { id: 'videos', label: 'Videos' },
      ]} active={profileTab} onChange={(t) => {
        setProfileTab(t as typeof profileTab);
        if (t === 'posts' && tabPosts === null && me) {
          apiFetch<any[]>(`/users/${me.id}/posts`).then(setTabPosts).catch(() => setTabPosts([]));
        }
      }} />

      {profileTab === 'posts' && (
        <div className="profile-cols">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="card" style={{ cursor: 'pointer' }} onClick={() => setPostModalOpen(true)}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 16px' }}>
              <Avatar name={me.display_name} src={me.avatar_url} size="md" />
              <div className="input" style={{ flex: 1, border: 'none', boxShadow: 'none', padding: '8px 12px', background: 'var(--surface-2)', borderRadius: 'var(--r-pill)', color: 'var(--muted)' }}>
                What's on your mind, {me.display_name?.split(' ')[0] ?? ''}?
              </div>
            </div>
          </div>

          {postModalOpen && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
              onClick={() => setPostModalOpen(false)}>
              <div className="card" style={{ width: 'min(500px, 100%)', maxHeight: '90vh', overflowY: 'auto', padding: 0 }}
                onClick={(e) => e.stopPropagation()}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--divider)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ margin: 0, fontSize: 'var(--fs-lg)' }}>Create post</h3>
                  <button className="btn sm btn-ghost" onClick={() => setPostModalOpen(false)} aria-label="Close">
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div style={{ padding: '20px' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 16 }}>
                    <Avatar name={me.display_name} src={me.avatar_url} size="md" />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 'var(--fs-md)' }}>{me.display_name}</div>
                      <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>@{me.username}</div>
                    </div>
                  </div>
                  <textarea ref={postTextRef} className="input" rows={4} placeholder={`What's on your mind, ${me.display_name?.split(' ')[0] ?? ''}?`}
                    value={postText} onChange={(e) => setPostText(e.target.value)}
                    style={{ border: 'none', boxShadow: 'none', padding: '12px 0', resize: 'none', fontSize: 15, background: 'transparent', width: '100%' }} />
                  {postMedia.length > 0 && (() => {
                    const count = postMedia.length;
                    const cls = count === 1 ? 'c1' : count === 2 ? 'c2' : count === 3 ? 'c3' : 'c4';
                    const visible = count > 4 ? postMedia.slice(0, 4) : postMedia;
                    const hidden = count - visible.length;
                    return (
                      <div className={`collage ${cls}`} style={{ marginTop: 12 }}>
                        {visible.map((m, i) => (
                          <div key={m.id} className="tile">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={m.preview} alt="" />
                            {i === visible.length - 1 && hidden > 0 && (
                              <span className="more-badge">+{hidden}</span>
                            )}
                            <button aria-label="Remove photo" onClick={() => setPostMedia((p) => p.filter((x) => x.id !== m.id))}
                              className="rm">×</button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div style={{ padding: '16px 20px', borderTop: '1px solid var(--divider)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input ref={setPostFileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple style={{ display: 'none' }}
                      onChange={(e) => { onPostFiles(e.target.files); e.target.value = ''; }} />
                    <button className="composer-tool" onClick={() => postFileRef?.click()} title="Photo/video">
                      <Icon name="camera" size={20} />
                    </button>
                    <button className="composer-tool" title="Tag people" disabled>
                      <Icon name="userplus" size={20} />
                    </button>
                    <span style={{ position: 'relative' }}>
                      <button className="composer-tool" onClick={() => setEmojiOpen((v) => !v)} title="Emoji" aria-label="Emoji">
                        <Icon name="smile" size={20} />
                      </button>
                      {emojiOpen && (
                        <div className="card" style={{ position: 'absolute', bottom: '110%', left: 0, width: 300, maxHeight: 280, overflowY: 'auto', padding: 8, zIndex: 40, boxShadow: 'var(--shadow-3)' }}>
                          {EMOJI_CATEGORIES.map((cat) => (
                            <div key={cat.label}>
                              <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', padding: '6px 4px 2px' }}>{cat.label}</div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 1 }}>
                                {cat.emojis.map((e) => (
                                  <button key={e} title={e} aria-label={`Insert ${e}`}
                                    style={{ border: 'none', background: 'none', fontSize: 17, cursor: 'pointer', padding: 3, borderRadius: 6 }}
                                    onClick={() => {
                                      const el = postTextRef.current;
                                      const pos = el ? el.selectionStart ?? postText.length : postText.length;
                                      const next = postText.slice(0, pos) + e + postText.slice(pos);
                                      setPostText(next);
                                      setEmojiOpen(false);
                                      requestAnimationFrame(() => {
                                        if (el) { el.focus(); el.setSelectionRange(pos + e.length, pos + e.length); }
                                      });
                                    }}>{e}</button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </span>
                    <button className="composer-tool" title="Location" disabled>
                      <Icon name="pinmap" size={20} />
                    </button>
                    <button className="composer-tool" title="Phone number" disabled>
                      <Icon name="phone" size={20} />
                    </button>
                    <label className="composer-tool" title="Who can see this" style={{ cursor: 'pointer' }}>
                      <Icon name={postVis === 'PUBLIC' ? 'globe' : postVis === 'FRIENDS' ? 'users' : 'lock'} size={20} />
                      <select className="input" style={{ border: 'none', background: 'transparent', padding: '0 4px', fontSize: 13, width: 'auto', boxShadow: 'none' }}
                        value={postVis} onChange={(e) => setPostVis(e.target.value as typeof postVis)} aria-label="Post audience">
                        <option value="PUBLIC">Public</option>
                        <option value="FRIENDS">Friends</option>
                        <option value="PRIVATE">Only me</option>
                      </select>
                    </label>
                    {postText.length > 0 && (
                      <span className="muted" style={{ fontSize: 11, marginLeft: 4 }}>{postText.length}/5000</span>
                    )}
                  </div>
                  <button className="btn" disabled={postBusy || (!postText.trim() && postMedia.length === 0)} onClick={publishPost}>
                    {postBusy ? 'Posting…' : 'Next'}
                  </button>
                </div>
                {uploadPct !== null && (
                  <div className="composer-upload">
                    <div style={{ width: `${uploadPct}%` }} />
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="card">
            <div className="post-feed">
            {tabPosts === null && <div className="muted" style={{ padding: '12px 0' }}>Loading posts…</div>}
            {tabPosts?.length === 0 && <Empty>No posts yet — share your first update above.</Empty>}
            {(tabPosts ?? []).slice(0, visiblePosts).map((p: any) => {
              const mediaIds: string[] = p.media_ids ? String(p.media_ids).split(',').filter(Boolean) : [];
              const isOwn = Number(p.author_id) === me.id;
              return (
                <div key={p.id} className="post-item">
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Avatar name={p.author_name || me.display_name} src={p.author_avatar ?? me.avatar_url} size="sm" />
                    <div className="who" style={{ flex: 1 }}>
                      <div className="name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {p.author_name || me.display_name}
                        {!!p.is_pinned && <Icon name="pin" size={12} className="muted" />}
                        {!!p.edited_at && <span className="muted" style={{ fontSize: 11 }}>(edited)</span>}
                      </div>
                      <div className="sub">{timeAgo(p.created_at) || '—'} · {p.visibility === 'PUBLIC' ? 'Public' : p.visibility === 'FRIENDS' ? 'Friends' : 'Only me'}</div>
                    </div>
                    <span style={{ position: 'relative' }}>
                      <button className="btn sm btn-ghost" aria-label="Post options" onClick={() => setPostMenu(postMenu === p.id ? null : p.id)}>
                        <Icon name="more" size={14} />
                      </button>
                      {postMenu === p.id && (
                        <div className="menu-pop" style={{ right: 0, top: '110%', width: 190, padding: 6 }}>
                          {isOwn && (<>
                            <button className="list-item" style={menuItem} onClick={() => { setPostMenu(null); setEditingPost({ id: p.id, text: p.text_content ?? '' }); }}>
                              <Icon name="edit" size={15} className="inline-ic" /> Edit post
                            </button>
                            <button className="list-item" style={menuItem} onClick={() => postAction(p, 'pin', !p.is_pinned)}>
                              <Icon name="pin" size={15} className="inline-ic" /> {p.is_pinned ? 'Unpin post' : 'Pin post'}
                            </button>
                            <button className="list-item" style={menuItem} onClick={() => postAction(p, 'archive', true)}>
                              <Icon name="archive" size={15} className="inline-ic" /> Archive post
                            </button>
                            <button className="list-item" style={{ ...menuItem, color: 'var(--danger, #c0392b)' }} onClick={() => { setPostMenu(null); permanentDelete(p); }}>
                              <Icon name="trash" size={15} className="inline-ic" /> Delete permanently
                            </button>
                          </>)}
                          <button className="list-item" style={menuItem} onClick={() => { setPostMenu(null); togglePostSave(p); }}>
                            <Icon name="bookmark" size={15} className="inline-ic" /> {p.saved_by_me ? 'Unsave post' : 'Save post'}
                          </button>
                        </div>
                      )}
                    </span>
                  </div>
                  {p.text_content && <div style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{p.text_content}</div>}
                  {mediaIds.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: mediaIds.length > 1 ? 'repeat(2, 1fr)' : '1fr', gap: 6, marginTop: 8 }}>
                      {mediaIds.map((mid) => (
                        <SignedImage key={mid} media={`/api/media/${mid}/content`} alt="post media"
                          style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 10 }} />
                      ))}
                    </div>
                  )}
                  <div className="post-action-bar">
                    <span style={{ position: 'relative' }}
                      onMouseEnter={() => { if (rxCloseTimer.current) clearTimeout(rxCloseTimer.current); setRxPicker(p.id); }}
                      onMouseLeave={() => { rxCloseTimer.current = window.setTimeout(() => setRxPicker((v) => (v === p.id ? null : v)), 250); }}>
                      <button className="btn sm btn-ghost" onClick={() => {
                          const cur = postRx[p.id]?.myReaction;
                          if (cur) react(p, cur); else setRxPicker(rxPicker === p.id ? null : p.id);
                        }}
                        style={{ color: postRx[p.id]?.myReaction || p.liked_by_me ? 'var(--brand)' : undefined }}>
                        {postRx[p.id]?.myReaction
                          ? <span style={{ fontSize: 16, lineHeight: 1 }}>{RX.find((r) => r.key === postRx[p.id].myReaction)?.emoji ?? '👍'}</span>
                          : <Icon name="thumbs" size={14} className="inline-ic" />}
                        Like {postRx[p.id]?.total ?? p.like_count ?? 0}
                      </button>
                      {rxPicker === p.id && (
                        <div className="reaction-bar">
                          {RX.map((r) => (
                            <button key={r.key} title={r.label} aria-label={r.label}
                              onClick={() => react(p, r.key)}
                              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 6, borderRadius: '50%', fontSize: 24, lineHeight: 1 }}>
                              {r.emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </span>
                    <button className="btn sm btn-ghost" onClick={() => toggleComments(p)}>
                      <Icon name="chat" size={14} className="inline-ic" /> Comment {p.comment_count ?? 0}
                    </button>
                    <span style={{ position: 'relative' }}>
                      <button className="btn sm btn-ghost" aria-label="Share post"
                        onClick={() => { setShareMenu(shareMenu === p.id ? null : p.id); setShareConvFor(null); }}>
                        <Icon name="share" size={14} className="inline-ic" /> Share
                      </button>
                      {shareMenu === p.id && (
                        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
                          onClick={() => setShareMenu(null)}>
                          <div className="card" style={{ width: 'min(500px, 100%)', maxHeight: '90vh', overflowY: 'auto', padding: 0, background: '#1a1a1a', color: '#fff' }}
                            onClick={(e) => e.stopPropagation()}>
                            <div style={{ padding: '16px 20px', borderBottom: '1px solid #333', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <h3 style={{ margin: 0, fontSize: 'var(--fs-lg)', color: '#fff' }}>Share to Feed</h3>
                              <button className="btn sm btn-ghost" onClick={() => setShareMenu(null)} aria-label="Close" style={{ color: '#fff', background: 'transparent', border: 'none', padding: 4, cursor: 'pointer' }}>
                                <Icon name="close" size={18} />
                              </button>
                            </div>
                            <div style={{ padding: '20px' }}>
                              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 16 }}>
                                <Avatar name={me.display_name} src={me.avatar_url} size="md" />
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontWeight: 600, fontSize: 'var(--fs-md)', color: '#fff' }}>{me.display_name}</div>
                                  <div style={{ fontSize: 'var(--fs-sm)', color: '#888' }}>@{me.username}</div>
                                  <select className="input" style={{ marginTop: 8, background: '#333', border: '1px solid #444', color: '#fff', padding: '6px 10px', borderRadius: 6, fontSize: 13 }}
                                    value={postVis} onChange={(e) => setPostVis(e.target.value as typeof postVis)}>
                                    <option value="PUBLIC">Public</option>
                                    <option value="FRIENDS">Friends</option>
                                    <option value="PRIVATE">Only me</option>
                                  </select>
                                </div>
                              </div>
                              <textarea className="input" rows={3} placeholder="Say something about this..."
                                style={{ background: '#222', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: 8, resize: 'none', width: '100%', fontSize: 14 }} />
                            </div>
                            <div style={{ padding: '16px 20px', borderTop: '1px solid #333' }}>
                              <button className="btn" style={{ width: '100%', background: '#3478d4', color: '#fff' }} onClick={() => { setShareMenu(null); publishPost(); }}>
                                Share now
                              </button>
                            </div>
                            <div style={{ padding: '16px 20px', borderTop: '1px solid #333' }}>
                              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: '#fff' }}>Send in Messenger</div>
                              <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 8 }}>
                                {shareConvs === null && <div className="muted" style={{ color: '#888' }}>Loading chats…</div>}
                                {shareConvs?.length === 0 && <div className="muted" style={{ color: '#888' }}>No conversations yet</div>}
                                {shareConvs?.slice(0, 10).map((c: any) => (
                                  <button key={c.id} style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 8, borderRadius: 8, background: '#222', border: '1px solid #333', cursor: 'pointer' }}
                                    onClick={() => { setShareMenu(null); sendPostToChat(p, c.id); }}>
                                    <Avatar name={c.title || c.name} src={c.avatar} size="md" />
                                    <span style={{ fontSize: 11, color: '#ccc', maxWidth: 60, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title || c.name || `Chat #${c.id}`}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div style={{ padding: '16px 20px', borderTop: '1px solid #333' }}>
                              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: '#fff' }}>Share to</div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center' }}
                                  onClick={() => { setShareMenu(null); openShareChat(p); }}>
                                  <Icon name="chat" size={24} style={{ color: '#3478d4' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>Messenger</span>
                                </button>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center' }}
                                  onClick={() => { setShareMenu(null); nativeSharePost(p); }}>
                                  <Icon name="share" size={24} style={{ color: '#25d366' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>WhatsApp</span>
                                </button>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center', opacity: 0.5 }}
                                  disabled>
                                  <Icon name="camera" size={24} style={{ color: '#f77f00' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>Your story</span>
                                </button>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center' }}
                                  onClick={() => { setShareMenu(null); copyPostLink(p); }}>
                                  <Icon name="copy" size={24} style={{ color: '#888' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>Copy link</span>
                                </button>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center', opacity: 0.5 }}
                                  disabled>
                                  <Icon name="users" size={24} style={{ color: '#9333ea' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>Group</span>
                                </button>
                                <button className="list-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, background: '#222', border: '1px solid #333', borderRadius: 8, cursor: 'pointer', textAlign: 'center', opacity: 0.5 }}
                                  disabled>
                                  <Icon name="user" size={24} style={{ color: '#ec4899' }} />
                                  <span style={{ fontSize: 12, color: '#ccc' }}>Friend's profile</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </span>
                  </div>
                  {shareConvFor === p.id && (
                    <div className="card" style={{ marginTop: 10, padding: '10px 12px', border: '1px solid var(--divider)' }}>
                      <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Send this post to…</div>
                      {shareConvs === null && <div className="muted">Loading chats…</div>}
                      {shareConvs?.length === 0 && <div className="muted">No conversations yet — start one from Chat.</div>}
                      {shareConvs?.slice(0, 8).map((c: any) => (
                        <button key={c.id} className="list-item" style={{ ...menuItem, width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}
                          onClick={() => sendPostToChat(p, c.id)}>
                          <Icon name="chat" size={15} className="inline-ic" /> {c.title || c.name || `Chat #${c.id}`}
                        </button>
                      ))}
                      <button className="btn sm btn-ghost" style={{ marginTop: 6 }} onClick={() => setShareConvFor(null)}>Cancel</button>
                    </div>
                  )}
                  {commentsFor === p.id && (
                    <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                      {(() => {
                        const list = comments[p.id] ?? [];
                        const roots = list.filter((c: any) => !c.parent_id);
                        const repliesOf = (pid: number) => list.filter((c: any) => Number(c.parent_id) === pid);
                        const renderComment = (c: any, depth: number) => (
                          <div key={c.id} style={{ display: 'flex', gap: 8, marginBottom: 6, marginLeft: depth * 28 }}>
                            <Avatar name={c.author_name || c.username || '?'} src={c.author_avatar} size="sm" />
                            <div style={{ background: 'var(--bg, #f4f6f8)', borderRadius: 10, padding: '6px 10px', flex: 1 }}>
                              <div style={{ fontSize: 12, fontWeight: 600 }}>{c.author_name || c.username}</div>
                              <div style={{ fontSize: 13 }}>{c.text_content ?? c.text ?? c.body}</div>
                              <button className="btn sm btn-ghost" style={{ padding: '0 4px', fontSize: 11 }}
                                onClick={() => { setReplyTo({ postId: p.id, commentId: c.id, name: c.author_name || c.username || 'user' }); setCommentText(''); }}>
                                Reply
                              </button>
                            </div>
                          </div>
                        );
                        return (<>
                          {roots.map((c: any) => (
                            <div key={c.id}>
                              {renderComment(c, 0)}
                              {repliesOf(c.id).map((r: any) => renderComment(r, 1))}
                            </div>
                          ))}
                        </>);
                      })()}
                      {(comments[p.id] ?? []).length === 0 && <div className="muted" style={{ fontSize: 13 }}>No comments yet.</div>}
                      {replyTo?.postId === p.id && (
                        <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                          Replying to @{replyTo?.name} <button className="btn sm btn-ghost" style={{ padding: '0 4px', fontSize: 11 }} onClick={() => setReplyTo(null)}>cancel</button>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <input className="input" style={{ flex: 1 }}
                          placeholder={replyTo?.postId === p.id ? `Reply to @${replyTo?.name ?? ''}…` : 'Write a comment…'} value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') addComment(p.id); }} />
                        <button className="btn sm" onClick={() => addComment(p.id)}>Send</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {(tabPosts?.length ?? 0) > visiblePosts && (
              <div ref={postsSentinelRef} style={{ padding: '12px 0', textAlign: 'center' }}>
                <button className="btn sm secondary" onClick={() => setVisiblePosts((v) => v + 8)}>
                  Load more posts ({tabPosts!.length - visiblePosts} remaining)
                </button>
              </div>
            )}
            {(tabPosts?.length ?? 0) <= visiblePosts && (tabPosts?.length ?? 0) > 8 && (
              <div className="muted" style={{ textAlign: 'center', padding: '10px 0', fontSize: 12 }}>— All posts loaded —</div>
            )}
            </div>
          </div>
        </div>

        <div className="profile-side">
          {renderIntroCard()}
        </div>
        </div>
      )}

      {profileTab === 'about' && (
        <div className="grid cols-2">
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="section-title">Profile details</div>
            <div className="details-form">
              <div className="details-group">
                <div className="group-title">Basic information</div>
                <div className="details-grid">
                  <label className="field-label">Date of birth
                    <input className="input" type="date" value={extForm.dateOfBirth}
                      onChange={(e) => setExtForm({ ...extForm, dateOfBirth: e.target.value })} /></label>
                  <label className="field-label">Gender
                    <select className="input" value={extForm.gender}
                      onChange={(e) => setExtForm({ ...extForm, gender: e.target.value })}>
                      <option value="">—</option><option value="MALE">Male</option>
                      <option value="FEMALE">Female</option><option value="OTHER">Other</option>
                      <option value="PREFER_NOT">Prefer not to say</option>
                    </select></label>
                  <label className="field-label">Relationship status
                    <input className="input" value={extForm.relationshipStatus}
                      onChange={(e) => setExtForm({ ...extForm, relationshipStatus: e.target.value })} /></label>
                  <label className="field-label">Custom status
                    <input className="input" value={extForm.customStatus} placeholder="e.g. Busy, At the gym…"
                      onChange={(e) => setExtForm({ ...extForm, customStatus: e.target.value })} /></label>
                </div>
              </div>
              <div className="details-group">
                <div className="group-title">Work &amp; education</div>
                <div className="details-grid">
                  <label className="field-label">Profession
                    <input className="input" value={extForm.profession} placeholder="e.g. Software Engineer"
                      onChange={(e) => setExtForm({ ...extForm, profession: e.target.value })} /></label>
                  <label className="field-label">Education
                    <input className="input" value={extForm.education} placeholder="e.g. BUET, CSE"
                      onChange={(e) => setExtForm({ ...extForm, education: e.target.value })} /></label>
                </div>
              </div>
              <div className="details-group">
                <div className="group-title">Places &amp; contact</div>
                <div className="details-grid">
                  <label className="field-label">Country
                    <input className="input" value={extForm.country} placeholder="e.g. Bangladesh"
                      onChange={(e) => setExtForm({ ...extForm, country: e.target.value })} /></label>
                  <label className="field-label">City
                    <input className="input" value={extForm.city} placeholder="e.g. Dhaka"
                      onChange={(e) => setExtForm({ ...extForm, city: e.target.value })} /></label>
                  <label className="field-label">Website
                    <input className="input" type="url" value={extForm.website} placeholder="https://…"
                      onChange={(e) => setExtForm({ ...extForm, website: e.target.value })} /></label>
                </div>
              </div>
              <div className="details-group">
                <div className="group-title">Interests &amp; links</div>
                <div className="details-grid">
                  <label className="field-label">Interests <span className="hint">comma separated</span>
                    <input className="input" value={extForm.interests} placeholder="cricket, coding, travel"
                      onChange={(e) => setExtForm({ ...extForm, interests: e.target.value })} /></label>
                  <label className="field-label">Social links <span className="hint">JSON</span>
                    <input className="input" value={extForm.socialLinks} placeholder='{"facebook":"https://…"}'
                      onChange={(e) => setExtForm({ ...extForm, socialLinks: e.target.value })} /></label>
                </div>
              </div>
              <div className="details-group">
                <div className="group-title">Who can see this</div>
                <div className="vis-list">
                  {([['phoneVisibility', 'Phone number'], ['birthdayVisibility', 'Birthday'], ['friendsVisibility', 'Friends list']] as const).map(([key, label]) => (
                    <div className="vis-row" key={key}>
                      <span className="vis-name">{label}</span>
                      <select className="input" value={extForm[key]}
                        onChange={(e) => setExtForm({ ...extForm, [key]: e.target.value })} aria-label={`${label} visibility`}>
                        <option value="EVERYONE">Everyone</option>
                        <option value="FRIENDS">Friends</option>
                        <option value="NOBODY">Only me</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
              <div className="details-actions">
                <span className="muted" style={{ fontSize: 12 }}>Changes apply to your public profile instantly.</span>
                <button className="btn sm" onClick={saveExtended}>Save details</button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="section-title">Verification</div>
            <ErrorBox error={verifError} />
            {verif?.verified
              ? <Badge>Verified account</Badge>
              : <p className="muted" style={{ fontSize: 13 }}>Get a verified badge after admin review of your profile.</p>}
            {(verif?.requests ?? []).slice(0, 3).map((r) => (
              <div key={r.id} className="list-item" style={{ padding: '8px 0' }}>
                <div className="who"><div className="name">{r.type}</div><div className="sub">{r.createdAt ? new Date(String(r.createdAt).replace(' ', 'T')).toLocaleDateString('en-GB') : '—'}</div></div>
                <Badge tone={r.status === 'APPROVED' ? 'ok' : r.status === 'REJECTED' ? 'danger' : 'warn'}>{r.status}</Badge>
              </div>
            ))}
            {!verif?.verified && !(verif?.requests ?? []).some((r) => r.status === 'PENDING') && (
              <button className="btn sm" disabled={verifBusy} onClick={requestVerification} style={{ marginTop: 8 }}>
                {verifBusy ? 'Requesting…' : 'Request verification'}
              </button>
            )}
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <div className="section-title">Profile QR</div>
            {qrDataUrl
              ? <img src={qrDataUrl} alt="Profile QR" width={120} height={120} style={{ borderRadius: 8 }} />
              : <div className="muted" style={{ fontSize: 13 }}>Loading…</div>}
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Share to let people add you</div>
          </div>

          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="section-title">Featured items</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <select className="input" style={{ width: 110 }} value={featForm.itemType}
                onChange={(e) => setFeatForm({ ...featForm, itemType: e.target.value })}>
                <option value="POST">Post</option><option value="PHOTO">Photo</option><option value="LINK">Link</option>
              </select>
              <input className="input" style={{ width: 140 }} placeholder="Item ID" value={featForm.itemId}
                onChange={(e) => setFeatForm({ ...featForm, itemId: e.target.value })} />
              <button className="btn sm" onClick={addFeaturedItem}>Feature</button>
            </div>
            {featured.length === 0 && <div className="muted" style={{ fontSize: 13 }}>Nothing featured yet.</div>}
            {featured.map((f) => (
              <div key={f.id} className="list-item">
                <div className="who"><div className="name">{f.itemType} #{f.itemId}</div><div className="sub">Order {f.sortOrder}</div></div>
                <button className="btn sm btn-ghost" onClick={() => removeFeaturedItem(f.itemType, f.itemId)}>Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {profileTab === 'friends' && (
        <div className="profile-cols">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <div className="card">
              <div className="section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                Friends ({tabFriends?.length ?? 0})
                <input className="input" style={{ width: 200, padding: '6px 10px', fontSize: 13 }} placeholder="Search friends…"
                  value={friendSearch} onChange={(e) => setFriendSearch(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {([['ALL', 'All'], ['FAVORITE', '★ Favorites'], ['CLOSE_FRIEND', 'Close friends'], ['ACQUAINTANCE', 'Acquaintances']] as const).map(([id, label]) => (
                  <button key={id} className={friendFilter === id ? 'btn sm' : 'btn sm secondary'} onClick={() => setFriendFilter(id)}>{label}</button>
                ))}
              </div>
              {tabFriends === null && <div className="muted">Loading…</div>}
              {(() => {
                const q = friendSearch.trim().toLowerCase();
                const list = (tabFriends ?? []).filter((f: any) => {
                  const u = f.friend ?? f.user ?? f;
                  if (friendFilter !== 'ALL' && String(u.friend_list ?? 'FRIEND') !== friendFilter) return false;
                  if (q && !`${u.display_name ?? ''} ${u.username ?? ''}`.toLowerCase().includes(q)) return false;
                  return true;
                });
                if (tabFriends && list.length === 0) return <Empty>{q || friendFilter !== 'ALL' ? 'No friends match this filter.' : 'No friends yet.'}</Empty>;
                return list.map((f: any) => {
                const u = f.friend ?? f.user ?? f;
                return (
                  <div className="list-item" key={u.id ?? u.user_id}>
                    <Avatar name={u.display_name || u.username} src={u.avatar_url} size="sm" />
                    <div className="who">
                      <div className="name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {u.display_name || u.username || `User #${u.id ?? u.user_id}`}
                        {u.friend_list === 'FAVORITE' && <Icon name="star" size={12} style={{ color: 'var(--brand)' }} />}
                        {u.friend_list === 'CLOSE_FRIEND' && <Badge tone="ok">Close</Badge>}
                      </div>
                      <div className="sub">@{u.username}</div>
                    </div>
                    {u.username && (
                      <button className="btn sm secondary" onClick={() => { window.location.href = `/u/${u.username}`; }}>View</button>
                    )}
                  </div>
                );
                });
              })()}
            </div>
          </div>
          <div className="profile-side">
            {renderIntroCard()}
          </div>
        </div>
      )}

      {profileTab === 'photos' && (
        <div className="profile-cols">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="card">
            <div className="section-title">Photos</div>
            {photoHistory.length === 0 && me.avatar_url == null && <Empty>No photos yet.</Empty>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {me.avatar_url && (
                <div onClick={() => setViewer(me.avatar_url)} role="button" aria-label="View profile photo"
                  style={{ cursor: 'zoom-in' }}>
                  <SignedImage media={me.avatar_url} alt="profile" style={{ width: 120, height: 120, borderRadius: '50%', objectFit: 'cover', ...focalStyle(me.avatar_position) }} />
                </div>
              )}
              {photoHistory.map((h) => (
                <div key={h.id} onClick={() => setViewer(`/api/media/${h.mediaId}/content`)} role="button" aria-label="View photo"
                  style={{ cursor: 'zoom-in' }}>
                  <SignedImage media={`/api/media/${h.mediaId}/content`} alt=""
                    style={{ width: 120, height: 120, borderRadius: 12, objectFit: 'cover' }} />
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              Albums
              <button className="btn sm secondary" disabled={albumBusy} onClick={createAlbum}>
                <Icon name="folderplus" size={14} className="inline-ic" /> New album
              </button>
            </div>
            {albums === null && <div className="muted">Loading…</div>}
            {albums?.length === 0 && <Empty>No albums yet — create one to organize your photos.</Empty>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
              {albums?.map((a) => (
                <div key={a.id} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', cursor: 'pointer' }}
                  onClick={() => openAlbum(a.id)}>
                  <div style={{ height: 90, borderRadius: 10, background: 'var(--bg, #f4f6f8)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    {a.coverMediaId
                      ? <SignedImage media={`/api/media/${a.coverMediaId}/content`} alt={a.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <Icon name="folder" size={28} className="muted" />}
                  </div>
                  <div className="name" style={{ marginTop: 6 }}>{a.title}</div>
                  <div className="sub">{a.photoCount} photo{a.photoCount === 1 ? '' : 's'} · {a.privacy}</div>
                </div>
              ))}
            </div>
          </div>

          {albumDetail && (
            <div className="card">
              <div className="section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span>{albumDetail.title} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>({albumDetail.photos?.length ?? 0})</span></span>
                <span style={{ display: 'flex', gap: 8 }}>
                  <label className="btn sm secondary" style={{ cursor: albumBusy ? 'wait' : 'pointer' }}>
                    <Icon name="imageplus" size={14} className="inline-ic" /> Add photos
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple style={{ display: 'none' }}
                      onChange={(e) => { uploadToAlbum(albumDetail.id, e.target.files); e.target.value = ''; }} />
                  </label>
                  <button className="btn sm secondary" onClick={() => setAlbumDetail(null)}>Close</button>
                  <button className="btn sm" style={{ background: 'var(--danger, #c0392b)', color: '#fff' }} onClick={() => deleteAlbum(albumDetail.id)}>Delete album</button>
                </span>
              </div>
              {albumBusy && <div className="muted" style={{ fontSize: 13 }}>Uploading…</div>}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {albumDetail.photos?.map((p: any) => (
                  <div key={p.photoId} style={{ position: 'relative' }}>
                    <div onClick={() => setViewer(`/api/media/${p.mediaId}/content`)} role="button" aria-label="View photo" style={{ cursor: 'zoom-in' }}>
                      <SignedImage media={`/api/media/${p.mediaId}/content`} alt=""
                        style={{ width: 120, height: 120, borderRadius: 12, objectFit: 'cover' }} />
                    </div>
                    <button aria-label="Remove from album"
                      onClick={() => removeAlbumPhoto(p.photoId)}
                      style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,.55)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                ))}
                {albumDetail.photos?.length === 0 && <Empty>This album is empty — add photos above.</Empty>}
              </div>
            </div>
          )}
        </div>
        <div className="profile-side">
          {renderIntroCard()}
        </div>
        </div>
      )}

      {profileTab === 'videos' && (
        <div className="card">
          <Empty>No videos yet — video posts are not supported yet.</Empty>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
        onChange={(e) => { pickPhoto('avatar', e.target.files?.[0]); e.target.value = ''; }} />

      {/* photo reposition/upload editor */}
      {editor && (
        <div role="dialog" aria-modal="true" aria-label={editor.kind === 'cover' ? 'Edit cover photo' : 'Edit profile photo'}
          onClick={closeEditor}
          style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(680px, 100%)', padding: 20 }}>
            <div className="section-title" style={{ marginBottom: 12 }}>
              {editor.kind === 'cover' ? 'Cover photo' : 'Profile photo'}
              {uploadPct !== null && <span className="muted" style={{ fontWeight: 400, marginLeft: 8 }}>Uploading {uploadPct}%</span>}
            </div>
            <PhotoEditor src={editor.src} shape={editor.kind === 'cover' ? 'rect' : 'circle'}
              initial={editor.initial} busy={uploadPct !== null}
              onSave={saveEditor} onCancel={closeEditor} />
          </div>
        </div>
      )}

      {/* remove confirmation */}
      {confirmRemove && (
        <div role="dialog" aria-modal="true" aria-label="Confirm removal"
          onClick={() => setConfirmRemove(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 96, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(360px, 100%)', padding: 20, textAlign: 'center' }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>
              Remove {confirmRemove === 'cover' ? 'cover' : 'profile'} photo?
            </div>
            <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
              This cannot be undone. You can upload a new photo afterwards.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button className="btn sm btn-ghost" onClick={() => setConfirmRemove(null)}>Cancel</button>
              <button className="btn sm" style={{ background: 'var(--danger, #c0392b)', color: '#fff' }}
                onClick={async () => {
                  const kind = confirmRemove;
                  setConfirmRemove(null);
                  if (kind === 'cover') await removeCover(); else await removePhoto();
                }}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* edit post */}
      {editingPost && (
        <div role="dialog" aria-modal="true" aria-label="Edit post"
          onClick={() => setEditingPost(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 96, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: 'min(480px, 100%)', padding: 20 }}>
            <div className="section-title" style={{ marginBottom: 10 }}>Edit post</div>
            <textarea className="input" rows={4} value={editingPost.text}
              onChange={(e) => setEditingPost({ ...editingPost, text: e.target.value })} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn sm btn-ghost" onClick={() => setEditingPost(null)}>Cancel</button>
              <button className="btn sm" onClick={saveEditPost}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* full-screen photo viewer */}
      {viewer && (
        <div onClick={() => setViewer(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, cursor: 'zoom-out' }}>
          <SignedImage media={viewer} alt="profile photo" style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 8 }} />
        </div>
      )}

      {editing && (
        <div className="card">
          <h3>Edit profile</h3>
          <div className="grid cols-2">
            <input className="input" placeholder="Display name" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
            <div>
              <input className="input" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              {unameCheck && (
                <div style={{ fontSize: 12, marginTop: 4, color: unameCheck.available ? 'var(--ok, #1a7f37)' : 'var(--danger, #c0392b)' }}>
                  {unameCheck.available ? `@${unameCheck.username ?? form.username} is available` : (unameCheck.reason ?? 'Username unavailable')}
                </div>
              )}
            </div>
            <input className="input" placeholder="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            <input className="input" placeholder="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            <select className="input" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })}>
              <option value="bn">বাংলা</option>
              <option value="en">English</option>
            </select>
            <input className="input" placeholder="Bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
          {msg && <div className="muted" style={{ marginTop: 8 }}>{msg}</div>}
          <button className="btn" style={{ marginTop: 12 }} disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      )}
      {msg && !editing && <div className="muted">{msg}</div>}
    </div>
  );
}
