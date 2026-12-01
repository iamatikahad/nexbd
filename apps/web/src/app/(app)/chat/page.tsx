'use client';

import { Fragment, MouseEvent as ReactMouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch, initAuthFromStorage } from '@/lib/api';
import type { Socket } from 'socket.io-client';
import { Badge, SignedImage, SignedAudio, SignedVideo, timeAgo } from '@/components/ui';
import { playOnce, playLoop, stopLoop, getSoundPrefs } from '@/lib/sounds';
import { Icon } from '@/components/icons';

interface Conversation {
  id: number; type: string; title: string | null; description?: string | null;
  avatar_url?: string | null; last_msg_preview: string | null; last_msg_at: string | null;
  unread_count: number; my_membership?: number; my_role?: string; myRole?: string;
  last_msg_sender_name?: string | null;
  is_pinned?: number; isPinned?: number; is_archived?: number; isArchived?: number;
  is_muted?: number; isMuted?: number; is_favorite?: number; isFavorite?: number;
  muted_until?: string | null; mutedUntil?: string | null;
  wallpaper?: string | null; notify_mode?: string; notifyMode?: string;
  nickname?: string | null; quickEmoji?: string | null;
  other_user_id?: number | null; other_name?: string | null;
  other_username?: string | null; other_avatar_url?: string | null;
  other_online?: number | null; other_verified?: number | null;
  folderId?: number | null; require_approval?: number; disappearing_seconds?: number | null;
  request_state?: string | null; requestState?: string | null;
  request_spam?: number; requestSpam?: number;
  is_marketplace?: number; isMarketplace?: number;
  disappearingSeconds?: number | null;
}

interface Message {
  id: number; conversation_id: number; sender_id: number; msg_type: string;
  content: string | null; media_id?: number | null;
  sender_name: string | null; sender_username: string | null; sender_avatar?: string | null;
  sender_online?: number; sender_verified?: number;
  is_edited: number; is_deleted?: number; deleted_for_everyone?: number;
  pinned: number; created_at: string; reply_content?: string | null;
  reply_sender_name?: string | null; reply_to_id?: number | null;
  thread_root_id?: number | null; is_silent?: number; is_announcement?: number;
  contact_user_id?: number | null; ref_type?: string | null; ref_id?: number | null;
  poll_id?: number | null; forwarded_from_id?: number | null;
  location_lat?: number | null; location_lng?: number | null; location_name?: string | null;
}

interface Member {
  user_id: number; username: string; display_name: string; avatar_url: string | null;
  is_online?: number; is_verified?: number; role: string; joined_at?: string;
}

interface PollData {
  id: number; question: string; allowMultiple: number; isQuiz: number;
  correctOptionId?: number | null;
  options: { id: number; text: string; votes: number; myVote: number }[];
}

interface PendingMsg { clientMsgId: string; content: string; failed?: boolean }

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
type EmojiLib = typeof import('@/lib/emojis');
const WALLPAPERS = ['', '#ffffff', '#f0f7ff', '#fdf3e7', '#eef7ee', '#f7eefb', '#1f2937'];

function Avatar({ name, avatar, online, size = 36 }: {
  name?: string | null; avatar?: string | null; online?: boolean; size?: number;
}) {
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      {avatar
        ? <SignedImage media={avatar} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }} />
        : <div style={{ width: size, height: size, borderRadius: '50%', background: 'var(--brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size * 0.4 }}>
            {(name || '?').slice(0, 1).toUpperCase()}
          </div>}
      {online !== undefined && (
        <span style={{
          position: 'absolute', bottom: 0, right: 0, width: size * 0.3, height: size * 0.3,
          borderRadius: '50%', border: '2px solid #fff',
          background: online ? '#31A24C' : '#9ca3af',
        }} />
      )}
    </div>
  );
}

export default function ChatPage() {
  const searchParams = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [meId, setMeId] = useState<number>(0);
  const [meName, setMeName] = useState('');
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState('');
  const [showNewChat, setShowNewChat] = useState<'direct' | 'group' | null>(null);
  const [inviteToken, setInviteToken] = useState('');
  const [convFilter, setConvFilter] = useState<'inbox' | 'communities' | 'unread' | 'favorites' | 'archived'>('inbox');
  const [convsLoading, setConvsLoading] = useState(true);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [msgsLoadingOlder, setMsgsLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [convMenu, setConvMenu] = useState<{ x: number; y: number; conv: Conversation } | null>(null);
  const [chatSearch, setChatSearch] = useState('');
  const [globalSearchQ, setGlobalSearchQ] = useState('');
  const [globalResults, setGlobalResults] = useState<any[] | null>(null);

  // action state
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [pinnedMsgs, setPinnedMsgs] = useState<Message[]>([]);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [msgReactions, setMsgReactions] = useState<Record<number, { emoji: string; count: number; mine?: number; users?: string }[]>>({});
  const [myReact, setMyReact] = useState<Record<number, string>>({});
  const [reactFor, setReactFor] = useState<number | null>(null);
  const lpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const convReloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const receiptsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [actionMsgId, setActionMsgId] = useState<number | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; msg: Message } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<'info' | 'media' | 'files' | 'links' | 'members' | 'calls' | 'security' | 'scheduled' | 'settings'>('info');

  // new feature state
  const [members, setMembers] = useState<Member[]>([]);
  const [otherPresence, setOtherPresence] = useState<{ online: boolean; lastSeenAt: string | null; otherLastReadId: number } | null>(null);
  const [typingUsers, setTypingUsers] = useState<Set<number>>(new Set());
  const [recordingUser, setRecordingUser] = useState<number | null>(null);
  const [onlineMap, setOnlineMap] = useState<Record<number, boolean>>({});
  const [deliveredIds, setDeliveredIds] = useState<Set<number>>(new Set());
  const [threadRoot, setThreadRoot] = useState<Message | null>(null);
  const [threadMsgs, setThreadMsgs] = useState<Message[]>([]);
  const [polls, setPolls] = useState<Record<number, PollData>>({});
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiLib, setEmojiLib] = useState<EmojiLib | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');
  const [pollCreator, setPollCreator] = useState<{ question: string; options: string[]; allowMultiple: boolean; isQuiz: boolean } | null>(null);
  const [pending, setPending] = useState<PendingMsg[]>([]);
  const [recording, setRecording] = useState(false);
  const [folders, setFolders] = useState<any[]>([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [profileUser, setProfileUser] = useState<any | null>(null);
  const [activeCall, setActiveCall] = useState<any | null>(null);
  const [callStatus, setCallStatus] = useState<'idle' | 'outgoing' | 'incoming' | 'active'>('idle');
  const [callPhase, setCallPhase] = useState<'connecting' | 'connected' | 'failed'>('connecting');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callStatusRef = useRef(callStatus);
  callStatusRef.current = callStatus;
  const seenMsgIdsRef = useRef<Set<number>>(new Set());
  const conversationsRef = useRef<Conversation[]>([]);
  conversationsRef.current = conversations;
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [memberSearchQ, setMemberSearchQ] = useState('');
  const [joinRequests, setJoinRequests] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [convMedia, setConvMedia] = useState<Record<string, any[]>>({ media: [], files: [], links: [] });
  const [scheduledList, setScheduledList] = useState<any[]>([]);
  const [callHistory, setCallHistory] = useState<any[] | null>(null);
  const [encDevices, setEncDevices] = useState<any[] | null>(null);
  const [peerDevices, setPeerDevices] = useState<any[] | null>(null);
  const [encBusy, setEncBusy] = useState(false);
  const [convLabel, setConvLabel] = useState<string | null>(null);
  const [assignment, setAssignment] = useState<any | null>(null);
  const [pendingConv, setPendingConv] = useState<Conversation | null>(null);
  const [lockInput, setLockInput] = useState('');
  const [lockError, setLockError] = useState('');
  const unlockedRef = useRef<Set<number>>(new Set());

  // unified chat settings menu + dialogs
  const [chatMenu, setChatMenu] = useState<{ x: number; y: number } | null>(null);
  const [chatMenuMute, setChatMenuMute] = useState(false);
  const [quickEmojiOpen, setQuickEmojiOpen] = useState(false);
  useEffect(() => {
    if ((emojiOpen || quickEmojiOpen) && !emojiLib) {
      import('@/lib/emojis').then(setEmojiLib).catch(() => {});
    }
  }, [emojiOpen, quickEmojiOpen, emojiLib]);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [nicknameVal, setNicknameVal] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: number; name: string } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [readReceipts, setReadReceipts] = useState<boolean | null>(null);
  const [peerBlocked, setPeerBlocked] = useState(false);
  const [peerRestricted, setPeerRestricted] = useState(false);

  // ---------- messenger workspace shell ----------
  const [railView, setRailView] = useState<'chats' | 'people' | 'marketplace' | 'requests' | 'archive' | 'calls'>(
    () => {
      const view = searchParams.get('view');
      if (view === 'calls') return 'calls';
      if (view === 'people') return 'people';
      return 'chats';
    }
  );
  const [listCollapsed, setListCollapsed] = useState(false);
  const [meAvatar, setMeAvatar] = useState<string | null>(null);
  const [meUsername, setMeUsername] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [activeStatusOn, setActiveStatusOn] = useState(true);
  const [notes, setNotes] = useState<any[] | null>(null);
  const [noteDialog, setNoteDialog] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [friends, setFriends] = useState<any[] | null>(null);
  const [peopleQ, setPeopleQ] = useState('');
  const [peopleResults, setPeopleResults] = useState<any[] | null>(null);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [reqTab, setReqTab] = useState<'know' | 'spam'>('know');
  const [recipientQ, setRecipientQ] = useState('');
  const [recipientResults, setRecipientResults] = useState<any[] | null>(null);
  const [recipientLoading, setRecipientLoading] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef = useRef<number | null>(null);
  activeIdRef.current = activeId;
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const mentionCandidates = mentionQuery === null ? [] : members
    .filter((m) => m.username && m.username.toLowerCase().startsWith(mentionQuery.toLowerCase()))
    .slice(0, 6);
  function detectMention(text: string) {
    const el = composerRef.current;
    const pos = el ? el.selectionStart ?? text.length : text.length;
    const before = text.slice(0, pos);
    const m = before.match(/@([A-Za-z0-9_.]{0,50})$/);
    setMentionQuery(m ? m[1] : null);
    setMentionIdx(0);
  }
  function pickMention(m: Member) {
    const el = composerRef.current;
    const pos = el ? el.selectionStart ?? draft.length : draft.length;
    const before = draft.slice(0, pos);
    const after = draft.slice(pos);
    const replaced = before.replace(/@[A-Za-z0-9_.]{0,50}$/, `@${m.username} `);
    setDraft(replaced + after);
    setMentionQuery(null);
    requestAnimationFrame(() => { el?.focus(); });
  }

  function autosizeComposer() {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 140) + 'px';
  }

  function insertEmojiAtCursor(emoji: string) {
    const el = composerRef.current;
    const pos = el ? el.selectionStart ?? draft.length : draft.length;
    const next = draft.slice(0, pos) + emoji + draft.slice(pos);
    setDraft(next);
    requestAnimationFrame(() => {
      if (el) {
        const p = pos + emoji.length;
        el.focus();
        el.setSelectionRange(p, p);
        autosizeComposer();
      }
    });
  }

  useEffect(() => {
    const el = composerRef.current;
    if (el && !draft) el.style.height = 'auto';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // ---------- messenger workspace: notes / people / recipient search ----------
  const loadNotes = useCallback(async () => {
    try { setNotes(await apiFetch<any[]>('/chat/notes')); }
    catch { setNotes([]); }
  }, []);

  useEffect(() => {
    if (railView !== 'people') return;
    if (friends === null) {
      apiFetch<any[]>('/friends').then(setFriends).catch(() => setFriends([]));
    }
    const q = peopleQ.trim();
    if (!q) { setPeopleResults(null); setPeopleLoading(false); return; }
    setPeopleLoading(true);
    const t = setTimeout(async () => {
      try {
        setPeopleResults(await apiFetch<any[]>(`/users/search?q=${encodeURIComponent(q)}&limit=20`));
      } catch { setPeopleResults([]); }
      finally { setPeopleLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [railView, peopleQ, friends]);

  useEffect(() => {
    if (!showNewChat) { setRecipientQ(''); setRecipientResults(null); return; }
    const q = recipientQ.trim();
    if (!q) { setRecipientResults(null); setRecipientLoading(false); return; }
    setRecipientLoading(true);
    const t = setTimeout(async () => {
      try {
        setRecipientResults(await apiFetch<any[]>(`/users/search?q=${encodeURIComponent(q)}&limit=15`));
      } catch { setRecipientResults([]); }
      finally { setRecipientLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [showNewChat, recipientQ]);

  function toggleListCollapsed() {
    setListCollapsed((v) => {
      localStorage.setItem('nexbd_chatlist_collapsed', v ? '0' : '1');
      return !v;
    });
  }

  async function openDmWith(userId: number) {
    try {
      const res = await apiFetch<{ id: number }>('/chat/conversations', {
        method: 'POST', body: JSON.stringify({ type: 'DIRECT', userId }),
      });
      setShowNewChat(null); setRecipientQ(''); setPeopleQ('');
      setRailView('chats');
      await loadConversations();
      openConversation({ id: res.id, type: 'DIRECT', title: null, last_msg_preview: null, last_msg_at: null, unread_count: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start chat');
    }
  }

  async function respondRequest(c: Conversation, accept: boolean, spam = false) {
    try {
      await apiFetch(`/chat/conversations/${c.id}/request/${accept ? 'accept' : 'decline'}`, {
        method: 'POST', body: JSON.stringify({ spam }),
      });
      if (accept) {
        await loadConversations();
      } else {
        setActiveId((cur) => (cur === c.id ? null : cur));
        setMessages([]);
        await loadConversations();
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Request action failed'); }
  }

  async function saveMyNote() {
    try {
      await apiFetch('/chat/notes/me', { method: 'PUT', body: JSON.stringify({ content: noteText }) });
      setNoteDialog(false); loadNotes();
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to save note'); }
  }

  useEffect(() => {
    if (!prefsOpen) return;
    apiFetch<any>('/users/me/privacy').then((p) => {
      const v = p.online_status_visibility ?? p.onlineStatusVisibility;
      setActiveStatusOn(v !== 'PRIVATE');
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsOpen]);

  function toggleMessengerTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next === 'dark' ? 'dark' : '';
    localStorage.setItem('nexbd_theme', next);
    apiFetch('/settings', { method: 'PUT', body: JSON.stringify({ theme: next }) }).catch(() => {});
  }

  async function toggleActiveStatus() {
    const next = !activeStatusOn;
    try {
      await apiFetch('/users/me/privacy', {
        method: 'PUT',
        body: JSON.stringify({ onlineStatusVisibility: next ? 'EVERYONE' : 'PRIVATE' }),
      });
      setActiveStatusOn(next);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to update privacy'); }
  }

  // ---------- data loading ----------
  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setConvsLoading(true);
    try {
      const data = await apiFetch<Conversation[]>('/chat/conversations-advanced');
      setConversations(data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setConvsLoading(false);
    }
  }, []);

  // Debounced conversation-list reload for realtime events — bursts of
  // messages/reads collapse into a single refetch instead of N requests.
  const scheduleConvReload = useCallback(() => {
    if (convReloadTimer.current) clearTimeout(convReloadTimer.current);
    convReloadTimer.current = setTimeout(() => { void loadConversations(true); }, 600);
  }, [loadConversations]);

  const loadFolders = useCallback(async () => {
    try { setFolders(await apiFetch('/chat/folders')); } catch { /* non-fatal */ }
  }, []);

  const loadMembers = useCallback(async (convId: number) => {
    try {
      const data = await apiFetch<Member[]>(`/chat/conversations/${convId}/members`);
      setMembers(data);
      // hydrate presence for member list
      const ids = data.map((m) => m.user_id).filter((id) => id !== meId);
      if (ids.length) {
        try {
          const online = await apiFetch<{ userId: number; online: boolean }[]>(
            `/users/online?ids=${ids.join(',')}`);
          setOnlineMap((prev) => {
            const next = { ...prev };
            for (const o of online) next[o.userId] = o.online;
            return next;
          });
        } catch { /* non-fatal */ }
      }
    } catch { /* non-fatal */ }
  }, [meId]);

  const loadMessages = useCallback(async (convId: number) => {
    setMsgsLoading(true);
    try {
      const data = await apiFetch<Message[]>(`/chat/conversations/${convId}/messages?limit=50`);
      setMessages([...data].reverse());
      setHasOlder(data.length >= 50);
      apiFetch<{ message_id: number; emoji: string; count: number; mine?: number; users?: string }[]>(
        `/chat/conversations/${convId}/reactions`,
      ).then((rows) => {
        const map: Record<number, { emoji: string; count: number; mine?: number; users?: string }[]> = {};
        const mine: Record<number, string> = {};
        for (const r of rows) {
          const mid = Number(r.message_id);
          (map[mid] ??= []).push({ emoji: r.emoji, count: Number(r.count), mine: r.mine, users: r.users });
          if (r.mine === 1) mine[mid] = r.emoji;
        }
        setMsgReactions((prev) => ({ ...prev, ...map }));
        setMyReact((prev) => ({ ...prev, ...mine }));
      }).catch(() => {});
      await apiFetch(`/chat/conversations/${convId}/read`, { method: 'POST', body: '{}' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load messages');
    } finally {
      setMsgsLoading(false);
    }
  }, []);

  const loadOlderMessages = useCallback(async () => {
    if (!activeId || msgsLoadingOlder || messages.length === 0) return;
    const oldest = messages[0];
    setMsgsLoadingOlder(true);
    try {
      const data = await apiFetch<Message[]>(
        `/chat/conversations/${activeId}/messages?limit=50&before=${oldest.id}`);
      if (data.length) {
        setMessages((prev) => [...[...data].reverse(), ...prev]);
        setHasOlder(data.length >= 50);
      } else {
        setHasOlder(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load older messages');
    } finally {
      setMsgsLoadingOlder(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, messages, msgsLoadingOlder]);

  const loadPollsFor = useCallback(async (msgs: Message[]) => {
    const pollMsgs = msgs.filter((m) => m.poll_id);
    for (const m of pollMsgs) {
      if (polls[m.id]) continue;
      try {
        const p = await apiFetch<PollData>(`/chat/messages/${m.id}/poll`);
        setPolls((prev) => ({ ...prev, [m.id]: p }));
      } catch { /* poll may be deleted */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polls]);

  // close message menu / reaction picker / chat settings menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu && reactFor === null && !chatMenu && !quickEmojiOpen && !nicknameOpen && !reportOpen && !convMenu && !prefsOpen) return;
    const close = () => {
      setContextMenu(null); setReactFor(null); setChatMenu(null); setConvMenu(null); setPrefsOpen(false);
      setChatMenuMute(false); setQuickEmojiOpen(false); setNicknameOpen(false); setReportOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.msg-menu, .reaction-picker, .msg-toolbar, .chat-menu-panel, .chat-dialog, .chat-rail-prefs')) return;
      close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [contextMenu, reactFor, chatMenu, quickEmojiOpen, nicknameOpen, reportOpen, convMenu, prefsOpen]);

  // ---------- socket ----------
  useEffect(() => {
    initAuthFromStorage();
    apiFetch<{ id: number; display_name?: string; username?: string; avatar_url?: string | null }>('/users/me')
      .then((u) => {
        setMeId(u.id); setMeName(u.display_name || '');
        setMeUsername(u.username || ''); setMeAvatar(u.avatar_url ?? null);
      })
      .catch(() => {});
    loadConversations();
    loadFolders();
    loadNotes();
    setListCollapsed(localStorage.getItem('nexbd_chatlist_collapsed') === '1');
    setSoundOn(localStorage.getItem('nexbd_sound') !== '0');
    const token = localStorage.getItem('nexbd_access');
    if (!token) return;
    let cancelled = false;
    let socket: Socket | null = null;
    void import('socket.io-client').then(({ io }) => {
      if (cancelled) return;
      socket = io(`${process.env.NEXT_PUBLIC_API_URL?.replace('/api', '')}/realtime`, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        // Resend any queued (offline) messages.
        setPending((prev) => {
          prev.filter((p) => !p.failed).forEach((p) => {
            const cid = activeIdRef.current;
            if (cid) {
              apiFetch(`/chat/conversations/${cid}/messages`, {
                method: 'POST',
                body: JSON.stringify({ msgType: 'TEXT', content: p.content, clientMsgId: p.clientMsgId }),
              }).then(() => loadMessages(cid)).catch(() => {});
            }
          });
          return prev.filter((p) => p.failed);
        });
      });

      socket.on('message:new', (msg: Message & { conversation_id: number }) => {
        if (msg.conversation_id === activeIdRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.sender_id !== meId) {
            apiFetch(`/chat/messages/delivered`, {
              method: 'POST', body: JSON.stringify({ messageIds: [msg.id] }),
            }).catch(() => {});
          }
          if (msg.poll_id) loadPollsFor([msg]);
        }
        // Incoming message sound — skip own msgs, muted chats, dedupe by id.
        if (msg.sender_id !== meId && !seenMsgIdsRef.current.has(msg.id)) {
          seenMsgIdsRef.current.add(msg.id);
          const conv = conversationsRef.current.find((c) => c.id === msg.conversation_id);
          const muted = conv?.notify_mode === 'NONE' || (conv as any)?.notifyMode === 'NONE';
          if (!muted && msg.conversation_id !== activeIdRef.current) playOnce('incomingMessage');
        }
        scheduleConvReload();
      });
      socket.on('message:edited', (msg: Message & { conversation_id: number }) => {
        if (msg.conversation_id === activeIdRef.current) {
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
        }
      });
      socket.on('message:deleted', (d: { id: number }) => {
        setMessages((prev) => prev.filter((m) => m.id !== d.id));
        setThreadMsgs((prev) => prev.filter((m) => m.id !== d.id));
      });
      socket.on('message:pinned', (msg: Message & { conversation_id: number }) => {
        if (msg.conversation_id === activeIdRef.current) {
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
        }
      });
      socket.on('message:reaction', (d: { messageId: number; reactions: { emoji: string; count: number; users?: string }[] }) => {
        setMsgReactions((prev) => ({
          ...prev,
          [d.messageId]: (d.reactions || []).map((r) => ({
            ...r,
            mine: prev[d.messageId]?.find((x) => x.emoji === r.emoji)?.mine,
          })),
        }));
      });
      socket.on('poll:update', (d: { messageId: number }) => {
        setPolls((prev) => {
          const next = { ...prev };
          delete next[d.messageId];
          return next;
        });
        if (activeIdRef.current) loadMessages(activeIdRef.current).then(() => {});
      });
      socket.on('message:read', () => {
        scheduleConvReload();
        if (receiptsTimer.current) clearTimeout(receiptsTimer.current);
        receiptsTimer.current = setTimeout(() => { void refreshReceipts(); }, 800);
      });
      socket.on('message:delivered', (d: { userId: number; messageIds: number[] }) => {
        setDeliveredIds((prev) => {
          const next = new Set(prev);
          for (const id of d.messageIds) next.add(id);
          return next;
        });
      });
      socket.on('typing', (d: { conversationId: number; userId: number; isTyping: boolean }) => {
        if (d.conversationId !== activeIdRef.current) return;
        setTypingUsers((prev) => {
          const next = new Set(prev);
          if (d.isTyping) next.add(d.userId); else next.delete(d.userId);
          return next;
        });
      });
      socket.on('recording', (d: { conversationId: number; userId: number; isRecording: boolean }) => {
        if (d.conversationId !== activeIdRef.current) return;
        setRecordingUser(d.isRecording ? d.userId : null);
      });
      socket.on('presence:update', (d: { userId: number; online: boolean }) => {
        setOnlineMap((prev) => ({ ...prev, [d.userId]: d.online }));
      });
      socket.on('call:incoming', (call: any) => {
        stopLoop();
        const ev = call.callType === 'VIDEO' ? 'incomingVideoCall' : 'incomingAudioCall';
        playLoop(ev);
        if (call.conversationId === activeIdRef.current || true) {
          setActiveCall(call);
          setCallStatus('incoming');
          // Auto-decline if unanswered within the ring window.
          if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
          ringTimerRef.current = setTimeout(() => {
            if (callStatusRef.current === 'incoming') rejectCall();
          }, CALL_RING_TIMEOUT_MS);
        }
      });
      socket.on('call:answered', () => {
        stopLoop();
        setCallStatus('active');
        // Caller creates the offer once the callee has answered.
        void makeOffer();
      });
      socket.on('call:rejected', () => { stopLoop(); cleanupCall(); });
      socket.on('call:ended', () => { stopLoop(); cleanupCall(); });
      socket.on('call:signal', (d: { callId: number; fromUserId: number; data: any }) => {
        if (!activeCall || d.callId !== activeCall.callId) return;
        void handleSignal(d.fromUserId, d.data);
      });
      socket.on('chat:request', () => { scheduleConvReload(); loadNotes(); });
      socket.on('member:role', () => { if (activeIdRef.current) loadMembers(activeIdRef.current); });
    });
    return () => { cancelled = true; socket?.disconnect(); socketRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (activeId) loadPollsFor(messages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // Lazy-load per-tab data when the details panel switches.
  useEffect(() => {
    if (!detailsOpen || !activeId) return;
    if (detailsTab === 'calls' && callHistory === null) loadCallHistory();
    if (detailsTab === 'security') loadEncDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailsTab, detailsOpen, activeId]);

  // ---------- conversation actions ----------
  async function openConversation(conv: Conversation) {
    // Client-side chat lock (this device only — documented as UI-level protection).
    const lockKey = `nexbd_chatlock_${conv.id}`;
    const stored = localStorage.getItem(lockKey);
    if (stored && !unlockedRef.current.has(conv.id)) {
      setPendingConv(conv);
      setLockInput('');
      setLockError('');
      return;
    }
    setActiveId(conv.id);
    setMessages([]);
    setReplyTo(null);
    setEditing(null);
    setSearchResults(null);
    setSearchQ('');
    setThreadRoot(null);
    setThreadMsgs([]);
    setDetailsTab('info');
    setPinnedMsgs([]);
    setPinnedOpen(false);
    await loadMessages(conv.id);
    apiFetch<Message[]>(`/chat/conversations/${conv.id}/pinned`)
      .then((d) => setPinnedMsgs(d)).catch(() => {});
    await loadMembers(conv.id);
    await loadDraft(conv.id);
    socketRef.current?.emit('conversation:join', { conversationId: conv.id });
    refreshReceipts();
    refreshConvExtras(conv.id);
  }

  async function refreshReceipts() {
    if (!activeId) return;
    try {
      const r = await apiFetch<any>(`/chat/conversations/${activeId}/receipts`);
      if (r.type === 'DIRECT') {
        setOtherPresence({
          online: !!r.otherOnline,
          lastSeenAt: r.otherLastSeen ?? null,
          otherLastReadId: Number(r.otherLastReadId ?? 0),
        });
      } else setOtherPresence(null);
    } catch { /* non-fatal */ }
  }

  async function refreshConvExtras(convId: number) {
    try {
      const [media, files, links, label, assignment, scheduled] = await Promise.all([
        apiFetch<any[]>(`/chat/conversations/${convId}/media/media`).catch(() => []),
        apiFetch<any[]>(`/chat/conversations/${convId}/media/files`).catch(() => []),
        apiFetch<any[]>(`/chat/conversations/${convId}/media/links`).catch(() => []),
        apiFetch<{ label: string | null }>(`/chat/conversations/${convId}/label`).catch(() => ({ label: null })),
        apiFetch<any>(`/chat/conversations/${convId}/assignment`).catch(() => null),
        apiFetch<any[]>(`/chat/scheduled?conversationId=${convId}`).catch(() => []),
      ]);
      setConvMedia({ media, files, links });
      setScheduledList(scheduled);
      setConvLabel(label?.label ?? null);
      setAssignment(assignment ?? null);
    } catch { /* non-fatal */ }
    if ((conversations.find((c) => c.id === convId)?.type ?? '').includes('GROUP') ||
        conversations.find((c) => c.id === convId)?.type !== 'DIRECT') {
      try { setJoinRequests(await apiFetch(`/chat/conversations/${convId}/join-requests`)); } catch { setJoinRequests([]); }
      try { setInvites(await apiFetch(`/chat/conversations/${convId}/invites`)); } catch { setInvites([]); }
    }
  }

  async function loadDraft(convId: number) {
    try {
      const d = await apiFetch<any>(`/chat/conversations/${convId}/draft`);
      if (d?.content) setDraft(d.content);
    } catch { /* no draft */ }
  }

  function saveDraftSoon() {
    if (!activeId) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      apiFetch(`/chat/conversations/${activeId}/draft`, {
        method: 'PUT', body: JSON.stringify({ msgType: 'TEXT', content: draft }),
      }).catch(() => {});
    }, 800);
  }

  async function startGroupChat() {
    const memberIds = newGroupMembers.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => n > 0);
    if (!newGroupTitle.trim() || memberIds.length === 0) {
      setError('Group needs a title and at least one member ID');
      return;
    }
    try {
      const res = await apiFetch<{ id: number }>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ type: 'GROUP', title: newGroupTitle.trim(), memberIds }),
      });
      setNewGroupTitle(''); setNewGroupMembers(''); setShowNewChat(null);
      await loadConversations();
      openConversation({ id: res.id, type: 'GROUP', title: newGroupTitle, last_msg_preview: null, last_msg_at: null, unread_count: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create group');
    }
  }

  async function joinByInvite() {
    if (!inviteToken.trim()) return;
    try {
      const res = await apiFetch<any>(`/chat/invites/${inviteToken.trim()}/join`, { method: 'POST' });
      setInviteToken('');
      if (res.pending) setError('Join request sent — awaiting admin approval');
      await loadConversations();
      if (res.conversationId) openConversation({ id: res.conversationId, type: 'GROUP', title: null, last_msg_preview: null, last_msg_at: null, unread_count: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Join failed');
    }
  }

  // ---------- messaging ----------
  function emitTyping() {
    if (!activeId) return;
    socketRef.current?.emit('typing', { conversationId: activeId, isTyping: true });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socketRef.current?.emit('typing', { conversationId: activeId, isTyping: false });
    }, 2000);
  }

  // Re-entry guard: rapid Enter/click while a send is in-flight must not
  // produce duplicate messages (each call mints a new clientMsgId).
  const sendBusyRef = useRef(false);
  async function send(opts?: { silent?: boolean; scheduledAt?: string; poll?: typeof pollCreator; msgType?: string; mediaId?: number; extra?: Record<string, unknown> }) {
    if (sendBusyRef.current) return;
    sendBusyRef.current = true;
    try {
      await doSend(opts);
    } finally {
      sendBusyRef.current = false;
    }
  }

  async function doSend(opts?: { silent?: boolean; scheduledAt?: string; poll?: typeof pollCreator; msgType?: string; mediaId?: number; extra?: Record<string, unknown> }) {
    const text = draft;
    if (editing) {
      try {
        await apiFetch(`/chat/messages/${editing.id}`, {
          method: 'PUT', body: JSON.stringify({ content: text.trim() }),
        });
        setEditing(null); setDraft('');
        apiFetch(`/chat/conversations/${activeId}/draft`, { method: 'DELETE' }).catch(() => {});
        await loadMessages(activeId!);
      } catch (e) { setError(e instanceof Error ? e.message : 'Edit failed'); }
      return;
    }
    const isPoll = !!opts?.poll;
    const content = text;
    if (!content.trim() && !opts?.mediaId && !isPoll && !opts?.extra) return;
    if (!activeId) return;

    if (opts?.scheduledAt) {
      try {
        const body: any = { msgType: 'TEXT', content, sendAt: opts.scheduledAt };
        if (replyTo) body.replyToId = replyTo.id;
        await apiFetch(`/chat/conversations/${activeId}/schedule`, { method: 'POST', body: JSON.stringify(body) });
        setScheduleOpen(false); setScheduleAt(''); setReplyTo(null); setDraft('');
        refreshConvExtras(activeId);
      } catch (e) { setError(e instanceof Error ? e.message : 'Schedule failed'); }
      return;
    }

    const clientMsgId = crypto.randomUUID();
    const body: any = {
      msgType: opts?.msgType ?? 'TEXT',
      content: content || undefined,
      replyToId: replyTo?.id ?? undefined,
      clientMsgId,
      threadRootId: threadRoot?.id ?? undefined,
      silent: opts?.silent,
      mediaId: opts?.mediaId,
      ...opts?.extra,
    };
    if (isPoll && opts?.poll) {
      body.msgType = opts.poll.isQuiz ? 'QUIZ' : 'POLL';
      body.content = opts.poll.question;
      body.pollQuestion = opts.poll.question;
      body.pollOptions = opts.poll.options.filter((o) => o.trim()).map((o) => ({ text: o.trim() }));
      body.allowMultiple = opts.poll.allowMultiple;
    }
    setDraft(''); setReplyTo(null); setPollCreator(null);
    apiFetch(`/chat/conversations/${activeId}/draft`, { method: 'DELETE' }).catch(() => {});
    try {
      await apiFetch(`/chat/conversations/${activeId}/messages`, {
        method: 'POST', body: JSON.stringify(body),
      });
      if (!opts?.silent) playOnce('outgoingMessage');
      await loadMessages(activeId);
    } catch {
      // Offline queue: keep the message and retry on reconnect.
      setPending((prev) => [...prev, { clientMsgId, content, failed: false }]);
      setError('Message queued — will send when reconnected');
    }
  }

  // Messenger-style quick reaction: empty composer shows the conversation's
  // configured emoji; tapping it sends that emoji as a message.
  async function sendQuickEmoji() {
    if (!activeId) return;
    const emoji = quickEmojiChar;
    if (sendBusyRef.current) return;
    sendBusyRef.current = true;
    const clientMsgId = crypto.randomUUID();
    try {
      await apiFetch(`/chat/conversations/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ msgType: 'TEXT', content: emoji, clientMsgId }),
      });
      await loadMessages(activeId);
    } catch {
      setPending((prev) => [...prev, { clientMsgId, content: emoji, failed: false }]);
      setError('Message queued — will send when reconnected');
    } finally {
      sendBusyRef.current = false;
    }
  }

  async function retryPending(p: PendingMsg) {
    if (!activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ msgType: 'TEXT', content: p.content, clientMsgId: p.clientMsgId }),
      });
      setPending((prev) => prev.filter((x) => x.clientMsgId !== p.clientMsgId));
      await loadMessages(activeId);
    } catch {
      setPending((prev) => prev.map((x) => x.clientMsgId === p.clientMsgId ? { ...x, failed: true } : x));
    }
  }

  async function uploadAndSend(file: File) {
    if (!activeId) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('purpose', 'CHAT');
      const up = await apiFetch<{ id: number }>(`/media/upload`, { method: 'POST', body: fd });
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const isAudio = file.type.startsWith('audio/');
      await send({
        msgType: isImage ? 'IMAGE' : isVideo ? 'VIDEO' : isAudio ? 'AUDIO' : 'FILE',
        mediaId: up.id,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    }
  }

  async function startVoiceRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
        await uploadAndSend(file);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecording(true);
      socketRef.current?.emit('recording', { conversationId: activeId, isRecording: true });
    } catch {
      setError('Microphone access denied');
    }
  }

  function stopVoiceRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
    socketRef.current?.emit('recording', { conversationId: activeId, isRecording: false });
  }

  // ---------- search / pinned ----------
  async function doSearch() {
    if (!activeId || !searchQ.trim()) { setSearchResults(null); return; }
    try {
      const data = await apiFetch<Message[]>(`/chat/conversations/${activeId}/messages?q=${encodeURIComponent(searchQ)}`);
      setSearchResults([...data].reverse());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
    }
  }

  async function doGlobalSearch() {
    if (!globalSearchQ.trim()) { setGlobalResults(null); return; }
    try {
      setGlobalResults(await apiFetch<any[]>(`/chat/search?q=${encodeURIComponent(globalSearchQ)}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
    }
  }

  async function loadPinned() {
    if (!activeId) return;
    try {
      const data = await apiFetch<Message[]>(`/chat/conversations/${activeId}/pinned`);
      setPinnedMsgs(data);
      setPinnedOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load pinned');
    }
  }

  async function openThread(m: Message) {
    setThreadRoot(m);
    try {
      const data = await apiFetch<Message[]>(`/chat/conversations/${activeId}/threads/${m.id}?limit=100`);
      setThreadMsgs([...data].reverse());
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load thread'); }
  }

  async function loadThreadMsgs() {
    if (!activeId || !threadRoot) return;
    const data = await apiFetch<Message[]>(`/chat/conversations/${activeId}/threads/${threadRoot.id}?limit=100`);
    setThreadMsgs([...data].reverse());
  }

  // ---------- message actions ----------
  async function msgAction(fn: () => Promise<unknown>) {
    try { await fn(); setActionMsgId(null); setContextMenu(null); await loadMessages(activeId!); if (threadRoot) loadThreadMsgs(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); setActionMsgId(null); setContextMenu(null); }
  }

  function copyMessage(m: Message) {
    if (m.content) navigator.clipboard.writeText(m.content).catch(() => {});
    setContextMenu(null);
  }

  const reactBusyRef = useRef(false);
  async function reactTo(m: Message, emoji: string) {
    if (reactBusyRef.current) return;
    reactBusyRef.current = true;
    const mine = myReact[m.id];
    try {
      if (mine === emoji) {
        const res = await apiFetch<{ emoji: string; count: number; users?: string }[]>(
          `/chat/messages/${m.id}/reactions?emoji=${encodeURIComponent(emoji)}`, { method: 'DELETE' });
        setMsgReactions((p) => ({ ...p, [m.id]: res || [] }));
        setMyReact((p) => { const n = { ...p }; delete n[m.id]; return n; });
      } else {
        const res = await apiFetch<{ emoji: string; count: number; users?: string }[]>(
          `/chat/messages/${m.id}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) });
        setMsgReactions((p) => ({ ...p, [m.id]: (res || []).map((r) => ({ ...r })) }));
        setMyReact((p) => ({ ...p, [m.id]: emoji }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reaction failed');
    } finally {
      reactBusyRef.current = false;
    }
    setReactFor(null);
    setContextMenu(null);
  }

  // ---------- prefs / folders / admin ----------
  async function setPref(convId: number, prefs: Record<string, unknown>) {
    try {
      await apiFetch(`/chat/conversations/${convId}/members/me/prefs`, {
        method: 'PUT', body: JSON.stringify(prefs),
      });
      await loadConversations();
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to update'); }
  }

  async function createFolder() {
    if (!newFolderName.trim()) return;
    try {
      await apiFetch('/chat/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim(), conversationIds: activeId ? [activeId] : [] }),
      });
      setNewFolderName('');
      loadFolders(); loadConversations();
    } catch (e) { setError(e instanceof Error ? e.message : 'Folder failed'); }
  }

  async function assignFolder(folderId: number | null) {
    if (!activeId) return;
    // remove from all folders then add to chosen
    for (const f of folders) {
      const ids = (f.conversationIds ?? []).filter((c: number) => c !== activeId);
      if (folderId === f.id) ids.push(activeId);
      try {
        await apiFetch(`/chat/folders/${f.id}/conversations`, {
          method: 'PUT', body: JSON.stringify({ conversationIds: ids }),
        });
      } catch { /* non-fatal */ }
    }
    loadFolders(); loadConversations();
  }

  // ---------- conversation list context menu ----------
  async function convRowAction(conv: Conversation, action: string) {
    const pinned = !!(conv.is_pinned || conv.isPinned);
    const archived = !!(conv.is_archived || conv.isArchived);
    const effMuted = !!(conv.is_muted || conv.isMuted) &&
      (!(conv.muted_until || conv.mutedUntil) || new Date((conv.muted_until ?? conv.mutedUntil) as string) > new Date());
    try {
      switch (action) {
        case 'pin': await setPref(conv.id, { isPinned: !pinned }); break;
        case 'archive': await setPref(conv.id, { isArchived: !archived }); break;
        case 'mute': await setPref(conv.id, effMuted ? { isMuted: false } : { isMuted: true, mutedUntil: null }); break;
        case 'read': await apiFetch(`/chat/conversations/${conv.id}/read`, { method: 'POST', body: '{}' }); await loadConversations(); break;
        case 'unread': await apiFetch(`/chat/conversations/${conv.id}/unread`, { method: 'POST' }); await loadConversations(); break;
        case 'clear':
          if (confirm('Clear all messages in this chat for you?')) {
            await apiFetch(`/chat/conversations/${conv.id}/clear`, { method: 'POST' });
            if (activeId === conv.id) setMessages([]);
            await loadConversations();
          }
          break;
        case 'report':
          if (conv.type === 'DIRECT' && conv.other_user_id) {
            setReportTarget({ id: conv.other_user_id, name: conv.other_name || conv.other_username || `User #${conv.other_user_id}` });
            setReportOpen(true);
          }
          break;
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
  }

  async function convAction(action: string) {
    if (!activeId) return;
    const conv = conversations.find((c) => c.id === activeId);
    try {
      switch (action) {
        case 'pin': await setPref(activeId, { isPinned: !(conv?.is_pinned || conv?.isPinned) }); break;
        case 'favorite': await setPref(activeId, { isFavorite: !(conv?.is_favorite || conv?.isFavorite) }); break;
        case 'archive': await setPref(activeId, { isArchived: !(conv?.is_archived || conv?.isArchived) }); break;
        case 'mute1h': await setPref(activeId, { isMuted: true, mutedUntil: new Date(Date.now() + 3600e3).toISOString() }); break;
        case 'mute8h': await setPref(activeId, { isMuted: true, mutedUntil: new Date(Date.now() + 8 * 3600e3).toISOString() }); break;
        case 'muteAlways': await setPref(activeId, { isMuted: true, mutedUntil: null }); break;
        case 'unmute': await setPref(activeId, { isMuted: false }); break;
        case 'notifyAll': await setPref(activeId, { notifyMode: 'ALL' }); break;
        case 'notifyMentions': await setPref(activeId, { notifyMode: 'MENTIONS' }); break;
        case 'notifyNone': await setPref(activeId, { notifyMode: 'NONE' }); break;
        case 'wallpaper': {
          const w = WALLPAPERS[(WALLPAPERS.indexOf(conv?.wallpaper ?? '') + 1) % WALLPAPERS.length];
          await setPref(activeId, { wallpaper: w || null });
          break;
        }
        case 'mute24h': await setPref(activeId, { isMuted: true, mutedUntil: new Date(Date.now() + 24 * 3600e3).toISOString() }); break;
        case 'clear': if (confirm('Clear this chat for you?')) await apiFetch(`/chat/conversations/${activeId}/clear`, { method: 'POST' }); setMessages([]); break;
        case 'export': {
          const data = await apiFetch<any>(`/chat/conversations/${activeId}/export`);
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = `chat-${activeId}.json`; a.click();
          break;
        }
      }
      setDetailsOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
  }

  // ---------- unified chat settings menu ----------
  async function openChatMenu(e: ReactMouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setChatMenu({ x: r.right - 230, y: r.bottom + 6 });
    setChatMenuMute(false);
    // lazy-load peer state + my read-receipt preference
    if (otherMember) {
      apiFetch<any[]>('/friends/blocked').then((rows) => {
        setPeerBlocked((rows as any[]).some((b) => Number(b.id) === otherMember.user_id));
      }).catch(() => {});
      apiFetch<boolean>(`/friends/restrict/${otherMember.user_id}`).then((v) => {
        setPeerRestricted(!!v);
      }).catch(() => {});
    }
    if (readReceipts === null) {
      apiFetch<any>('/settings').then((s) => setReadReceipts(s.readReceipts !== false)).catch(() => {});
    }
  }

  async function saveNickname() {
    if (!activeId) return;
    await setPref(activeId, { nickname: nicknameVal.trim() || null });
    setNicknameOpen(false);
  }

  async function saveQuickEmoji(emoji: string) {
    if (!activeId) return;
    await setPref(activeId, { quickEmoji: emoji });
    setQuickEmojiOpen(false);
    loadConversations();
  }

  async function toggleReadReceipts() {
    const next = !(readReceipts ?? true);
    try {
      const s = await apiFetch<any>('/settings', { method: 'PUT', body: JSON.stringify({ readReceipts: next }) });
      setReadReceipts(s.readReceipts !== false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to update'); }
  }

  async function toggleBlock() {
    if (!otherMember) return;
    try {
      if (peerBlocked) {
        await apiFetch(`/friends/block/${otherMember.user_id}`, { method: 'DELETE' });
        setPeerBlocked(false);
      } else {
        if (!confirm(`Block ${otherMember.display_name || otherMember.username}? They won't be able to message you.`)) return;
        await apiFetch('/friends/block', { method: 'POST', body: JSON.stringify({ userId: otherMember.user_id }) });
        setPeerBlocked(true);
      }
      setChatMenu(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Block failed'); }
  }

  async function toggleRestrict() {
    if (!otherMember) return;
    try {
      if (peerRestricted) {
        await apiFetch(`/friends/restrict/${otherMember.user_id}`, { method: 'DELETE' });
        setPeerRestricted(false);
      } else {
        if (!confirm(`Restrict ${otherMember.display_name || otherMember.username}? They won't be able to send you messages.`)) return;
        await apiFetch(`/friends/restrict/${otherMember.user_id}`, { method: 'POST' });
        setPeerRestricted(true);
      }
      setChatMenu(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Restrict failed'); }
  }

  async function submitReport() {
    if (!reportTarget || !reportReason.trim()) return;
    try {
      await apiFetch(`/friends/report/${reportTarget.id}`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason.trim(), details: reportDetails.trim() || undefined }),
      });
      setReportOpen(false); setReportReason(''); setReportDetails('');
      setError('');
      alert('Report submitted. Our team will review it.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Report failed'); }
  }

  // ---------- attachments: location / contact / refs ----------
  function shareLocation(live = false) {
    if (!navigator.geolocation) { setError('Geolocation not supported by this browser'); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      const name = prompt('Location label (optional):') ?? '';
      await send({
        extra: {
          msgType: live ? 'LIVE_LOCATION' : 'LOCATION',
          locationLat: latitude, locationLng: longitude,
          locationName: name || undefined,
          content: name || (live ? 'Live location' : 'Location'),
        },
      });
    }, () => setError('Location permission denied'));
  }

  async function shareContact() {
    const uid = parseInt(prompt('User ID to share as contact:') ?? '', 10);
    if (!uid) return;
    const m = members.find((x) => x.user_id === uid);
    await send({
      extra: {
        msgType: 'CONTACT', contactUserId: uid,
        content: `Contact: ${m?.display_name || m?.username || `user #${uid}`}`,
      },
    });
  }

  async function shareRef(kind: 'PRODUCT' | 'ORDER' | 'MINIAPP' | 'PAYMENT' | 'BUSINESS_CARD') {
    const id = parseInt(prompt(`ID of the ${kind.toLowerCase().replace('_', ' ')} to share:`) ?? '', 10);
    if (!id) return;
    const msgType = kind === 'PAYMENT' ? 'PAYMENT_REQUEST' : kind;
    await send({
      extra: { msgType, refType: kind, refId: id, content: `${kind.replace('_', ' ')} #${id}` },
    });
  }

  // ---------- scheduled messages ----------
  async function cancelScheduled(id: number) {
    try {
      await apiFetch(`/chat/scheduled/${id}`, { method: 'DELETE' });
      refreshConvExtras(activeId!);
    } catch (e) { setError(e instanceof Error ? e.message : 'Cancel failed'); }
  }

  // ---------- chat lock (client-side, this device only) ----------
  function isLocked(convId: number) {
    return !!localStorage.getItem(`nexbd_chatlock_${convId}`) && !unlockedRef.current.has(convId);
  }

  async function submitLock() {
    if (!pendingConv) return;
    const hash = await sha256Hex(lockInput);
    if (hash === localStorage.getItem(`nexbd_chatlock_${pendingConv.id}`)) {
      unlockedRef.current.add(pendingConv.id);
      const c = pendingConv; setPendingConv(null); setLockInput(''); setLockError('');
      openConversation(c);
    } else {
      setLockError('Wrong PIN');
    }
  }

  async function toggleChatLock() {
    if (!activeId) return;
    const key = `nexbd_chatlock_${activeId}`;
    if (localStorage.getItem(key)) {
      localStorage.removeItem(key);
      unlockedRef.current.add(activeId);
      setError('Chat lock removed');
    } else {
      const pin = prompt('Set a PIN to lock this chat on this device (4–8 digits):');
      if (!pin || !/^\d{4,8}$/.test(pin)) { if (pin) setError('PIN must be 4–8 digits'); return; }
      localStorage.setItem(key, await sha256Hex(pin));
      unlockedRef.current.add(activeId);
      setError('Chat locked on this device');
    }
  }

  async function sha256Hex(text: string) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- calls ----------
  async function loadCallHistory() {
    try { setCallHistory(await apiFetch<any[]>('/chat/calls')); }
    catch { setCallHistory([]); }
  }

  // ---------- encryption devices ----------
  async function loadEncDevices() {
    try { setEncDevices(await apiFetch<any[]>('/chat/encryption/devices')); }
    catch { setEncDevices([]); }
    if (otherMember) {
      try { setPeerDevices(await apiFetch<any[]>(`/chat/users/${otherMember.user_id}/encryption/devices`)); }
      catch { setPeerDevices([]); }
    } else setPeerDevices(null);
  }

  async function registerEncDevice() {
    setEncBusy(true);
    try {
      let deviceId = localStorage.getItem('nexbd_enc_device');
      let publicKey = localStorage.getItem('nexbd_enc_pub');
      if (!deviceId || !publicKey) {
        deviceId = crypto.randomUUID();
        const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
        const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
        publicKey = btoa(String.fromCharCode(...new Uint8Array(raw)));
        localStorage.setItem('nexbd_enc_device', deviceId);
        localStorage.setItem('nexbd_enc_pub', publicKey);
      }
      const res = await apiFetch<any>('/chat/encryption/devices', {
        method: 'POST',
        body: JSON.stringify({ deviceId, label: navigator.userAgent.slice(0, 80), publicKey, algorithm: 'ECDH-P256' }),
      });
      setError(`Device registered — fingerprint ${String(res.fingerprint).slice(0, 16)}…`);
      loadEncDevices();
    } catch (e) { setError(e instanceof Error ? e.message : 'Registration failed'); }
    finally { setEncBusy(false); }
  }

  async function revokeEncDevice(id: number) {
    try {
      await apiFetch(`/chat/encryption/devices/${id}/revoke`, { method: 'POST' });
      loadEncDevices();
    } catch (e) { setError(e instanceof Error ? e.message : 'Revoke failed'); }
  }

  async function verifyPeerDevice(deviceId: string) {
    if (!otherMember) return;
    try {
      await apiFetch(`/chat/encryption/users/${otherMember.user_id}/devices/${encodeURIComponent(deviceId)}/verify`, { method: 'POST' });
      setError('Device verified — compare fingerprints with your contact in person');
      loadEncDevices();
    } catch (e) { setError(e instanceof Error ? e.message : 'Verify failed'); }
  }

  // ---------- business label / assignment ----------
  async function saveLabel() {
    if (!activeId) return;
    const label = prompt('Customer label (empty to clear):', convLabel ?? '');
    if (label === null) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/label`, { method: 'PUT', body: JSON.stringify({ label: label || null }) });
      refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  async function saveAssignment() {
    if (!activeId) return;
    const uid = prompt('Assign to agent user ID (empty to unassign):', assignment?.agentUserId ?? '');
    if (uid === null) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/assign`, {
        method: 'PUT', body: JSON.stringify({ agentUserId: uid.trim() ? Number(uid.trim()) : null }),
      });
      refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  // ---------- group admin ----------
  async function createInviteLink() {
    if (!activeId) return;
    try {
      const inv = await apiFetch<any>(`/chat/conversations/${activeId}/invites`, { method: 'POST', body: '{}' });
      await navigator.clipboard.writeText(`${window.location.origin}/chat?invite=${inv.token}`).catch(() => {});
      setError(`Invite link copied (token: ${inv.token})`);
      refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Invite failed'); }
  }

  async function decideJoin(requestId: number, approve: boolean) {
    if (!activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/join-requests/${requestId}`, {
        method: 'POST', body: JSON.stringify({ approve }),
      });
      refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  async function setRole(userId: number, role: string) {
    if (!activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/members/${userId}/role`, {
        method: 'PUT', body: JSON.stringify({ role }),
      });
      loadMembers(activeId); refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  async function announce() {
    const text = prompt('Announcement text:');
    if (!text || !activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/announce`, {
        method: 'POST', body: JSON.stringify({ content: text }),
      });
      loadMessages(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  async function toggleApproval() {
    if (!activeId) return;
    const conv = conversations.find((c) => c.id === activeId);
    try {
      await apiFetch(`/chat/conversations/${activeId}`, {
        method: 'PUT',
        body: JSON.stringify({ requireApproval: !(conv?.require_approval === 1) }),
      });
      loadConversations(); refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
  }

  async function searchMembers() {
    if (!activeId || !memberSearchQ.trim()) { loadMembers(activeId!); return; }
    try {
      const data = await apiFetch<Member[]>(`/chat/conversations/${activeId}/members/search?q=${encodeURIComponent(memberSearchQ)}`);
      setMembers(data as Member[]);
    } catch { /* non-fatal */ }
  }

  async function addMemberById() {
    const uid = parseInt(memberSearchQ, 10);
    if (!uid || !activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/members`, {
        method: 'POST', body: JSON.stringify({ userIds: [uid] }),
      });
      setMemberSearchQ(''); loadMembers(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Add failed'); }
  }

  async function removeMember(userId: number) {
    if (!activeId) return;
    try {
      await apiFetch(`/chat/conversations/${activeId}/members/${userId}`, { method: 'DELETE' });
      loadMembers(activeId); refreshConvExtras(activeId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Remove failed'); }
  }

  async function votePoll(messageId: number, optionIds: number[]) {
    try {
      await apiFetch(`/chat/messages/${messageId}/poll/vote`, {
        method: 'POST', body: JSON.stringify({ optionIds }),
      });
      const p = await apiFetch<PollData>(`/chat/messages/${messageId}/poll`);
      setPolls((prev) => ({ ...prev, [messageId]: p }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Vote failed'); }
  }

  // ---------- calls ----------
  // ---------- WebRTC media ----------
  const ICE_SERVERS: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    // TURN is injected at runtime from env (never hardcode secrets).
    ...(process.env.NEXT_PUBLIC_TURN_URL ? [{
      urls: process.env.NEXT_PUBLIC_TURN_URL,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
    }] : []),
  ];
  const CALL_RING_TIMEOUT_MS = 45_000;   // unanswered → auto-cancel
  const CALL_ICETIMEOUT_MS = 30_000;     // no ICE connection → fail
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceRestartedRef = useRef(false);

  function callPeer(): RTCPeerConnection | null { return pcRef.current; }

  async function ensurePeer(): Promise<RTCPeerConnection | null> {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate && activeCall) {
        void sendSignal({ type: 'ice', candidate: e.candidate.toJSON() });
      }
    };
    pc.ontrack = (e) => {
      setRemoteStream(e.streams[0] ?? null);
      setCallPhase('connected');
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') {
        setCallPhase('connected');
        iceRestartedRef.current = false;
        if (iceTimerRef.current) clearTimeout(iceTimerRef.current);
      } else if (s === 'failed') {
        // One ICE restart attempt before declaring failure.
        if (!iceRestartedRef.current) {
          iceRestartedRef.current = true;
          try { pc.restartIce(); } catch {}
          if (iceTimerRef.current) clearTimeout(iceTimerRef.current);
          iceTimerRef.current = setTimeout(() => {
            if (pcRef.current === pc && pc.connectionState !== 'connected') {
              setCallPhase('failed');
            }
          }, CALL_ICETIMEOUT_MS);
        } else {
          setCallPhase('failed');
        }
      } else if (s === 'disconnected') {
        // transient — give it a moment before failing
        if (iceTimerRef.current) clearTimeout(iceTimerRef.current);
        iceTimerRef.current = setTimeout(() => {
          if (pcRef.current === pc && pc.connectionState === 'disconnected') {
            setCallPhase('failed');
          }
        }, CALL_ICETIMEOUT_MS);
      }
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: activeCall?.callType === 'VIDEO',
      });
      setLocalStream(stream);
      localStreamRef.current = stream;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    } catch {
      setCallPhase('failed');
      setError('Camera/microphone permission denied');
    }
    return pc;
  }

  function peerTargetId(): number | null {
    if (!activeCall) return null;
    // Caller signals the other member; callee signals the caller.
    if (activeCall.callerId === meId) return otherMember?.user_id ?? null;
    return Number(activeCall.callerId);
  }

  async function sendSignal(data: any) {
    if (!activeCall) return;
    const target = peerTargetId();
    if (!target) return;
    try {
      await apiFetch(`/chat/calls/${activeCall.callId}/signal`, {
        method: 'POST',
        body: JSON.stringify({ targetUserId: target, data }),
      });
    } catch { /* signal relay failure — ICE will retry */ }
  }

  async function makeOffer() {
    const pc = await ensurePeer();
    if (!pc || pc.signalingState !== 'stable') return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal({ type: 'offer', sdp: offer.sdp });
      setCallPhase('connecting');
    } catch { setCallPhase('failed'); }
  }

  async function handleSignal(fromUserId: number, data: any) {
    if (!data?.type) return;
    const pc = await ensurePeer();
    if (!pc) return;
    try {
      if (data.type === 'offer') {
        await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal({ type: 'answer', sdp: answer.sdp });
      } else if (data.type === 'answer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      } else if (data.type === 'ice' && data.candidate) {
        await pc.addIceCandidate(data.candidate);
      }
    } catch { setCallPhase('failed'); }
  }

  function cleanupCall() {
    stopLoop();
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    if (iceTimerRef.current) { clearTimeout(iceTimerRef.current); iceTimerRef.current = null; }
    iceRestartedRef.current = false;
    try { pcRef.current?.close(); } catch {}
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
    setCallStatus('idle');
    setCallPhase('connecting');
    setMicOn(true); setCamOn(true);
  }

  function toggleMic() {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = next; });
    setMicOn(next);
  }

  function toggleCam() {
    const next = !camOn;
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = next; });
    setCamOn(next);
  }

  async function startCall(callType: 'VOICE' | 'VIDEO') {
    if (!activeId) return;
    try {
      const call = await apiFetch<any>(`/chat/conversations/${activeId}/calls`, {
        method: 'POST', body: JSON.stringify({ callType }),
      });
      setActiveCall(call);
      setCallStatus('outgoing');
      playLoop(callType === 'VIDEO' ? 'outgoingVideoCall' : 'outgoingAudioCall');
      // Auto-cancel if unanswered within the ring window.
      if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
      ringTimerRef.current = setTimeout(() => {
        if (callStatusRef.current === 'outgoing' || callStatusRef.current === 'incoming') endCall();
      }, CALL_RING_TIMEOUT_MS);
      // Pre-warm peer + local media so offer is instant on answer.
      void ensurePeer();
    } catch (e) { setError(e instanceof Error ? e.message : 'Call failed'); }
  }

  async function answerCall() {
    if (!activeCall) return;
    try {
      await apiFetch(`/chat/calls/${activeCall.callId}/answer`, { method: 'POST' });
      setCallStatus('active');
      // Callee waits for the caller's offer via call:signal.
      void ensurePeer();
    } catch (e) { setError(e instanceof Error ? e.message : 'Answer failed'); }
  }

  async function rejectCall() {
    if (!activeCall) return;
    try { await apiFetch(`/chat/calls/${activeCall.callId}/reject`, { method: 'POST' }); } catch {}
    cleanupCall();
  }

  async function endCall() {
    if (!activeCall) return;
    try { await apiFetch(`/chat/calls/${activeCall.callId}/end`, { method: 'POST' }); } catch {}
    cleanupCall();
  }

  // ---------- profile ----------
  async function openProfile(userId: number) {
    try {
      setProfileUser(await apiFetch(`/users/${userId}/profile`));
    } catch (e) { setError(e instanceof Error ? e.message : 'Profile failed'); }
  }

  // ---------- render helpers ----------
  const activeConv = conversations.find((c) => c.id === activeId);
  const convName = (c: Conversation) => {
    if (c.type === 'DIRECT' && c.nickname) return c.nickname;
    if (c.title) return c.title;
    if (c.type === 'DIRECT') {
      const other = members.find((m) => m.user_id !== meId);
      return c.other_name || other?.display_name || c.other_username || other?.username || `User #${c.id}`;
    }
    return `Group #${c.id}`;
  };
  const otherMember = activeConv?.type === 'DIRECT'
    ? members.find((m) => m.user_id !== meId) : null;

  const reqStateOf = (c: Conversation) => c.requestState ?? c.request_state ?? null;
  const isReqPending = (c: Conversation) => reqStateOf(c) === 'PENDING';
  const isReqSpam = (c: Conversation) =>
    reqStateOf(c) === 'DECLINED' && Number(c.requestSpam ?? c.request_spam ?? 0) === 1;
  const isReqHidden = (c: Conversation) => isReqPending(c) || reqStateOf(c) === 'DECLINED';
  const isArchivedOf = (c: Conversation) => !!(c.is_archived || c.isArchived);
  const isFavOf = (c: Conversation) => !!(c.is_favorite || c.isFavorite);
  const isCommunityOf = (c: Conversation) => c.type !== 'DIRECT';
  const isMarketplaceOf = (c: Conversation) => Number(c.isMarketplace ?? c.is_marketplace ?? 0) === 1;

  const requestConvs = conversations.filter((c) =>
    reqTab === 'know' ? isReqPending(c) : isReqSpam(c));
  const pendingRequestCount = conversations.filter(isReqPending).length;

  const filteredConvs = conversations
    .filter((c) => {
      const isArchived = isArchivedOf(c);
      if (railView === 'archive') return isArchived;
      if (railView === 'marketplace') return !isArchived && !isReqHidden(c) && isMarketplaceOf(c);
      if (railView !== 'chats') return false;
      if (isReqHidden(c) || isArchived) return false;
      if (convFilter === 'communities') return isCommunityOf(c);
      if (convFilter === 'unread') return (c.unread_count ?? 0) > 0;
      if (convFilter === 'favorites') return isFavOf(c);
      if (convFilter === 'archived') return isArchived;
      return true;
    })
    .filter((c) => !chatSearch || convName(c).toLowerCase().includes(chatSearch.toLowerCase()) ||
      (c.last_msg_preview ?? '').toLowerCase().includes(chatSearch.toLowerCase()))
    .sort((a, b) => {
      const ap = Number(a.is_pinned || a.isPinned || 0), bp = Number(b.is_pinned || b.isPinned || 0);
      if (ap !== bp) return bp - ap;
      return new Date(b.last_msg_at ?? 0).getTime() - new Date(a.last_msg_at ?? 0).getTime();
    });

  const shown = searchResults ?? messages;
  const wallpaper = activeConv?.wallpaper || '';
  const myRole = activeConv?.my_role ?? activeConv?.myRole ?? '';
  const isGroup = activeConv && activeConv.type !== 'DIRECT';
  const reqPendingActive = !!activeConv && isReqPending(activeConv);
  const myNote = (notes ?? []).find((n) => Number(n.userId) === meId)?.content ?? null;
  const quickEmojiChar = (() => {
    const e = activeConv?.quickEmoji;
    return e && e.trim() && !e.includes('?') ? e : '👍';
  })();

  const railItems: { view: typeof railView; icon: string; label: string; badge?: number; href?: string; setFilter?: 'inbox' | 'communities' | 'unread' | 'favorites' }[] = [
    { view: 'chats', icon: 'chat', label: 'Chats' },
    { view: 'people', icon: 'users', label: 'Contacts' },
    { view: 'chats', icon: 'users', label: 'Communities', setFilter: 'communities' },
    { view: 'calls', icon: 'phonecall', label: 'Calls' },
    { view: 'archive', icon: 'archive', label: 'Archived' },
  ];
  const showConvBrowser = railView === 'chats' || railView === 'archive' || railView === 'marketplace';

  const msgStatus = (m: Message) => {
    if (m.sender_id !== meId || activeConv?.type !== 'DIRECT') return null;
    if (otherPresence?.otherLastReadId && m.id <= otherPresence.otherLastReadId) return 'read';
    if (deliveredIds.has(m.id)) return 'delivered';
    return 'sent';
  };

  return (
    <div className={`chat-shell${activeId ? ' chat-open' : ''}${listCollapsed ? ' list-collapsed' : ''}`} style={{ display: 'flex', gap: 16, height: 'calc(100vh - 120px)' }}>
      {/* ============ NAVIGATION RAIL ============ */}
      <nav className="chat-rail-premium" aria-label="Messenger sections">
        {railItems.map((it) => (
          <button key={it.label} type="button"
            className={`chat-rail-btn-premium${railView === it.view && !it.setFilter ? ' active' : ''}${it.setFilter === convFilter ? ' active' : ''}`}
            aria-label={it.label} title={it.label}
            onClick={() => {
              if (it.href) {
                window.location.href = it.href;
              } else {
                setRailView(it.view);
                if (it.setFilter) setConvFilter(it.setFilter);
              }
            }}>
            <Icon name={it.icon} size={22} solid={railView === it.view && !it.setFilter} />
            {!!it.badge && <span className="chat-rail-badge">{it.badge > 99 ? '99+' : it.badge}</span>}
          </button>
        ))}
        <div className="chat-rail-spacer" />
        <button type="button" className="chat-rail-btn-premium" aria-label="Your profile" title="Your profile"
          onClick={() => meId && openProfile(meId)}>
          <Avatar name={meName || meUsername} avatar={meAvatar} size={30} />
        </button>
        <button type="button" className={`chat-rail-btn-premium${prefsOpen ? ' active' : ''}`}
          aria-label="Messenger preferences" title="Preferences"
          onClick={() => setPrefsOpen((v) => !v)}>
          <Icon name="account" size={20} solid={prefsOpen} />
        </button>
        <button type="button" className="chat-rail-btn-premium" aria-label="Toggle chat list" title="Toggle chat list"
          onClick={toggleListCollapsed}>
          <Icon name={listCollapsed ? 'forward2' : 'back'} size={20} />
        </button>
        {prefsOpen && (
          <div className="chat-rail-prefs" role="menu">
            <button type="button" className="msg-menu-item" onClick={toggleMessengerTheme}>
              <Icon name={document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'} size={16} />
              Dark mode: {document.documentElement.dataset.theme === 'dark' ? 'On' : 'Off'}
            </button>
            <button type="button" className="msg-menu-item" onClick={toggleActiveStatus}>
              <Icon name="dot" size={16} /> Active status: {activeStatusOn ? 'On' : 'Off'}
            </button>
            <button type="button" className="msg-menu-item" onClick={() => {
              setSoundOn((v) => { localStorage.setItem('nexbd_sound', v ? '0' : '1'); return !v; });
            }}>
              <Icon name={soundOn ? 'volume' : 'mute'} size={16} /> Notification sound: {soundOn ? 'On' : 'Off'}
            </button>
            <a className="msg-menu-item" href="/friends" style={{ textDecoration: 'none', color: 'inherit' }}>
              <Icon name="ban" size={16} /> Blocked accounts
            </a>
            <div className="muted" style={{ fontSize: 11, padding: '6px 10px', lineHeight: 1.4 }}>
              Per-chat locks: open a chat → settings → Chat lock.
            </div>
          </div>
        )}
      </nav>

      {listCollapsed && (
        <button type="button" className="chat-list-expand" aria-label="Expand chat list" title="Expand chat list"
          onClick={toggleListCollapsed}><Icon name="forward2" size={16} /></button>
      )}

      {/* ============ SIDEBAR ============ */}
      {!listCollapsed && (
      <div className="card chat-list" style={{ width: 360, display: 'flex', flexDirection: 'column', padding: 12, overflow: 'hidden' }}>
        {railView === 'people' && (
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>People</div>
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <Icon name="search" size={14} className="inline-ic" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
              <input className="input" style={{ padding: '8px 10px 8px 28px', fontSize: 13, width: '100%' }}
                placeholder="Search people…" aria-label="Search people" value={peopleQ} onChange={(e) => setPeopleQ(e.target.value)} />
            </div>
          </div>
        )}
        {railView === 'requests' && (
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Message requests</div>
            <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
              {([['know', 'You may know'], ['spam', 'Spam']] as const).map(([k, l]) => (
                <button key={k} type="button" className="btn btn-ghost"
                  style={{ padding: '3px 10px', fontSize: 11, fontWeight: reqTab === k ? 700 : 400 }}
                  onClick={() => setReqTab(k)}>{l}</button>
              ))}
            </div>
          </div>
        )}
        {showConvBrowser && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <strong style={{ fontSize: 15, minWidth: 84, flexShrink: 0 }}>
            {railView === 'archive' ? 'Archive' : railView === 'marketplace' ? 'Marketplace' : 'Chats'}
          </strong>
          <div style={{ position: 'relative', flex: 1 }}>
            <Icon name="search" size={14} className="inline-ic" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
            <input className="input" style={{ padding: '8px 10px 8px 28px', fontSize: 13, width: '100%' }}
              placeholder="Search chats…" aria-label="Search chats" value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} />
            {chatSearch && (
              <button className="icobtn" style={{ position: 'absolute', right: 2, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26 }}
                aria-label="Clear chat search" onClick={() => setChatSearch('')}><Icon name="close" size={12} /></button>
            )}
          </div>
          {railView !== 'archive' && (
            <button className="btn" style={{ padding: '8px 12px' }} aria-label="New message" title="New message" onClick={() => setShowNewChat(showNewChat ? null : 'direct')}><Icon name="squarepen" size={17} /></button>
          )}
        </div>
        )}
        {railView === 'chats' && (<>
        <input className="input" style={{ padding: '6px 10px', fontSize: 12, marginBottom: 8 }}
          placeholder="Search all messages… (Enter)" value={globalSearchQ}
          onChange={(e) => setGlobalSearchQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && doGlobalSearch()} />
        {globalResults && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8, maxHeight: 200, overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', fontSize: 12, fontWeight: 600 }}>
              Global results <button className="btn btn-ghost" style={{ padding: '0 6px' }} onClick={() => setGlobalResults(null)}><Icon name="close" size={13} /></button>
            </div>
            {globalResults.map((r) => (
              <div key={r.id} style={{ padding: '6px 8px', fontSize: 12, cursor: 'pointer' }}
                onClick={() => { setGlobalResults(null); openConversation({ id: r.convId, type: r.convType, title: r.convTitle, last_msg_preview: null, last_msg_at: null, unread_count: 0 }); }}>
                <strong>{r.senderName || 'System'}</strong> <span className="muted">in {r.convTitle || `#${r.convId}`}</span>
                <div className="muted">{r.contentPreview}</div>
              </div>
            ))}
            {globalResults.length === 0 && <div className="muted" style={{ padding: 8, fontSize: 12 }}>No results</div>}
          </div>
        )}
        <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
          {(['inbox', 'communities', 'unread', 'favorites'] as const).map((f) => (
            <button key={f} className="btn btn-ghost" style={{ padding: '3px 10px', fontSize: 11, fontWeight: convFilter === f ? 700 : 400 }}
              onClick={() => setConvFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
          ))}
        </div>

        {/* Messenger notes strip — 24h notes visible to accepted friends */}
        <div className="notes-strip">
          <button type="button" className="note-item note-add" aria-label="Add note"
            title={myNote ? `Your note: ${myNote}` : 'Add note'}
            onClick={() => { setNoteText(myNote ?? ''); setNoteDialog(true); }}>
            <Avatar name={meName || meUsername} avatar={meAvatar} size={44} />
            <span className="note-add-label">
              {myNote ? <span className="note-text">{myNote}</span> : <Icon name="plus" size={14} />}
            </span>
          </button>
          {(notes ?? []).filter((n) => Number(n.userId) !== meId).map((n) => (
            <button key={n.userId} type="button" className="note-item" aria-label={`Note from ${n.displayName || n.username}`}
              title={`${n.displayName || n.username}: ${n.content}`}
              onClick={() => openProfile(Number(n.userId))}>
              <Avatar name={n.displayName || n.username} avatar={n.avatarUrl} online={!!n.isOnline} size={44} />
              <span className="note-text">{n.content}</span>
            </button>
          ))}
        </div>
        </>)}
        {railView === 'chats' && (<>
        {showNewChat === 'direct' && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8, marginBottom: 8, position: 'relative' }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: recipientResults?.length ? 6 : 0 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Icon name="search" size={13} className="inline-ic" style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
                <input className="input" style={{ padding: '6px 8px 6px 26px', fontSize: 12, width: '100%' }}
                  placeholder="To: name or username…" aria-label="Recipient search"
                  value={recipientQ} onChange={(e) => setRecipientQ(e.target.value)} autoFocus />
              </div>
              <button className="btn btn-ghost" style={{ padding: '4px 8px' }} aria-label="New group" title="New group"
                onClick={() => setShowNewChat('group')}><Icon name="users" size={15} /></button>
            </div>
            {recipientLoading && <div className="muted" style={{ fontSize: 11, padding: '2px 4px' }}>Searching…</div>}
            {recipientResults && !recipientLoading && (
              <div style={{ maxHeight: 180, overflowY: 'auto' }}>
                {recipientResults.length === 0 && <div className="muted" style={{ fontSize: 12, padding: 6 }}>No users found</div>}
                {recipientResults.map((u) => (
                  <div key={u.id} role="button" tabIndex={0}
                    onClick={() => openDmWith(u.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') openDmWith(u.id); }}
                    style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 4px', borderRadius: 6, cursor: 'pointer' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--brand-light)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                    <Avatar name={u.display_name || u.username} avatar={u.avatar_url} size={30} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.display_name || u.username}</div>
                      <div className="muted" style={{ fontSize: 11 }}>@{u.username}</div>
                    </div>
                    <Icon name="msg" size={15} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {showNewChat === 'group' && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8, marginBottom: 8 }}>
            <input className="input" style={{ padding: '6px 8px', fontSize: 12, width: '100%', marginBottom: 6 }} placeholder="Group name" value={newGroupTitle} onChange={(e) => setNewGroupTitle(e.target.value)} />
            <input className="input" style={{ padding: '6px 8px', fontSize: 12, width: '100%', marginBottom: 6 }} placeholder="Member user IDs (comma separated)" value={newGroupMembers} onChange={(e) => setNewGroupMembers(e.target.value)} />
            <button className="btn" style={{ padding: '6px 12px', fontSize: 12, width: '100%' }} onClick={startGroupChat}>Create group</button>
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input className="input" style={{ padding: '6px 8px', fontSize: 12, flex: 1 }} placeholder="Invite link token" value={inviteToken} onChange={(e) => setInviteToken(e.target.value)} />
          <button className="btn btn-ghost" style={{ padding: '6px 10px', fontSize: 12 }} onClick={joinByInvite}>Join</button>
        </div>
        </>)}
        {showConvBrowser && (
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {convsLoading && filteredConvs.length === 0 && [0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 56, borderRadius: 8, marginBottom: 6 }} />
          ))}
          {!convsLoading && filteredConvs.length === 0 && (
            <div className="muted" style={{ padding: 12, textAlign: 'center' }}>
              {conversations.length === 0 ? 'No conversations yet — start a new chat' : 'No conversations match this filter'}
            </div>
          )}
          {filteredConvs.map((c) => {
            const isArchived = !!(c.is_archived || c.isArchived);
            const isMuted = !!(c.is_muted || c.isMuted);
            const muted = isMuted && (!c.muted_until && !c.mutedUntil || new Date((c.muted_until ?? c.mutedUntil) as string) > new Date());
            const isFav = !!(c.is_favorite || c.isFavorite);
            const isPinned = !!(c.is_pinned || c.isPinned);
            const other = c.type === 'DIRECT'
              ? (c.other_user_id
                  ? { user_id: c.other_user_id, display_name: c.other_name, username: c.other_username,
                      avatar_url: c.other_avatar_url, is_online: c.other_online, is_verified: c.other_verified }
                  : members.find((m) => m.user_id !== meId) ?? null)
              : null;
            const online = c.type === 'DIRECT'
              ? (c.other_online != null ? !!c.other_online : other ? (onlineMap[other.user_id] ?? !!other.is_online) : undefined)
              : undefined;
            return (
              <div key={c.id} role="button" tabIndex={0} className="conv-row"
                onClick={() => openConversation(c)}
                onKeyDown={(e) => { if (e.key === 'Enter') openConversation(c); }}
                onContextMenu={(e) => { e.preventDefault(); setConvMenu({ x: e.clientX, y: e.clientY, conv: c }); }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  lpTimer.current = setTimeout(() => setConvMenu({ x: t.clientX, y: t.clientY, conv: c }), 450);
                }}
                onTouchEnd={() => { if (lpTimer.current) clearTimeout(lpTimer.current); }}
                onTouchMove={() => { if (lpTimer.current) clearTimeout(lpTimer.current); }}
                style={{ padding: '8px', borderRadius: 8, cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center',
                  background: activeId === c.id ? 'var(--brand-light)' : 'transparent',
                  opacity: isArchived ? 0.6 : 1, userSelect: 'none' }}>
                <Avatar name={convName(c)} avatar={c.type === 'DIRECT' ? other?.avatar_url : c.avatar_url} online={online} size={40} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {isPinned && <Icon name="pin" size={11} className="inline-ic" />}{isFav && <Icon name="star" size={11} className="inline-ic" />}{convName(c)}
                      {c.type === 'DIRECT' && Number(c.other_verified) === 1 && <Icon name="badge" size={12} className="inline-ic" />}
                    </strong>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      {c.last_msg_at && <span className="muted" style={{ fontSize: 10 }}>{timeAgo(c.last_msg_at)}</span>}
                      {c.unread_count > 0 && <span className="badge">{c.unread_count}</span>}
                      <button type="button" className="icobtn conv-more" aria-label="Conversation options" title="More options"
                        onClick={(e) => {
                          e.stopPropagation();
                          const r = e.currentTarget.getBoundingClientRect();
                          setConvMenu({ x: r.left - 190, y: r.bottom + 4, conv: c });
                        }}>
                        <Icon name="ellipsis" size={15} />
                      </button>
                    </span>
                  </div>
                  <div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {muted && <Icon name="mute" size={11} className="inline-ic" />}
                    {c.type !== 'DIRECT' && c.last_msg_sender_name ? `${c.last_msg_sender_name}: ` : ''}
                    {c.last_msg_preview || 'No messages'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}

        {railView === 'people' && (
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {peopleLoading && <div className="muted" style={{ padding: 12, fontSize: 12 }}>Searching…</div>}
            {!peopleLoading && peopleQ.trim() && (peopleResults ?? []).length === 0 && (
              <div className="muted" style={{ padding: 12, fontSize: 12, textAlign: 'center' }}>No people found</div>
            )}
            {(peopleQ.trim() ? (peopleResults ?? []) : (friends ?? [])).map((p: any) => (
              <div key={p.id} role="button" tabIndex={0}
                onClick={() => openDmWith(p.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') openDmWith(p.id); }}
                style={{ padding: '8px', borderRadius: 8, cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--brand-light)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                <Avatar name={p.display_name} avatar={p.avatar_url} online={p.is_online == null ? undefined : !!p.is_online} size={40} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.display_name || p.username}
                  </div>
                  <div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.username ? `@${p.username}` : ''}{p.bio ? ` · ${p.bio}` : ''}
                  </div>
                </div>
                <Icon name="msg" size={16} />
              </div>
            ))}
            {!peopleQ.trim() && friends === null && (
              <div className="muted" style={{ padding: 12, fontSize: 12 }}>Loading…</div>
            )}
            {!peopleQ.trim() && friends !== null && friends.length === 0 && (
              <div className="muted" style={{ padding: 12, fontSize: 12, textAlign: 'center' }}>No friends yet</div>
            )}
          </div>
        )}

        {railView === 'requests' && (
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {requestConvs.length === 0 && (
              <div className="muted" style={{ padding: 12, fontSize: 12, textAlign: 'center' }}>
                {reqTab === 'know' ? 'No message requests' : 'No spam reports'}
              </div>
            )}
            {requestConvs.map((c) => {
              const other = c.other_user_id
                ? { user_id: c.other_user_id, display_name: c.other_name, username: c.other_username,
                    avatar_url: c.other_avatar_url, is_online: c.other_online }
                : null;
              return (
                <div key={c.id} style={{ padding: '8px', borderRadius: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <div style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center' }}
                    onClick={() => openConversation(c)} role="button" tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') openConversation(c); }}>
                    <Avatar name={convName(c)} avatar={other?.avatar_url} online={other ? (onlineMap[other.user_id] ?? !!other.is_online) : undefined} size={40} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{convName(c)}</strong>
                        {c.last_msg_at && <span className="muted" style={{ fontSize: 10 }}>{timeAgo(c.last_msg_at)}</span>}
                      </div>
                      <div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: (c.unread_count ?? 0) > 0 ? 700 : 400 }}>
                        {c.last_msg_preview || 'No messages'}
                      </div>
                    </div>
                  </div>
                  <span style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                    <button className="icobtn" aria-label="Accept request" title="Accept"
                      onClick={() => respondRequest(c, true)}><Icon name="check" size={16} /></button>
                    <button className="icobtn" aria-label="Delete request" title="Delete"
                      onClick={() => respondRequest(c, false)}><Icon name="trash" size={15} /></button>
                    {reqTab === 'know' && c.other_user_id ? (
                      <button className="icobtn" aria-label="Report spam" title="Report spam"
                        onClick={async () => {
                          await respondRequest(c, false, true);
                          apiFetch(`/friends/report/${c.other_user_id}`, {
                            method: 'POST', body: JSON.stringify({ reason: 'SPAM', details: 'Message request marked as spam' }),
                          }).catch(() => {});
                        }}><Icon name="flag" size={15} /></button>
                    ) : reqTab === 'spam' ? (
                      <button className="icobtn" aria-label="Not spam — accept" title="Not spam"
                        onClick={() => respondRequest(c, true)}><Icon name="check" size={16} /></button>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* conversation row context menu */}
        {convMenu && (() => {
          const c = convMenu.conv;
          const MW = 200, MH = 240;
          const mx = Math.max(8, Math.min(convMenu.x, window.innerWidth - MW - 8));
          const my = Math.max(8, Math.min(convMenu.y, window.innerHeight - MH - 8));
          const pinned = !!(c.is_pinned || c.isPinned);
          const archived = !!(c.is_archived || c.isArchived);
          const effMuted = !!(c.is_muted || c.isMuted) &&
            (!(c.muted_until || c.mutedUntil) || new Date((c.muted_until ?? c.mutedUntil) as string) > new Date());
          const it = (icon: string, label: string, fn: () => void) => (
            <button key={label} className="msg-menu-item"
              onClick={() => { setConvMenu(null); fn(); }}>
              <Icon name={icon} size={15} />{label}
            </button>
          );
          return (
            <div className="msg-menu" style={{ left: mx, top: my, minWidth: MW }}
              onClick={(e) => e.stopPropagation()}>
              {it('check', 'Mark as read', () => convRowAction(c, 'read'))}
              {it('mail', 'Mark as unread', () => convRowAction(c, 'unread'))}
              {it(pinned ? 'pinoff' : 'pin', pinned ? 'Unpin' : 'Pin', () => convRowAction(c, 'pin'))}
              {it(effMuted ? 'bellring' : 'belloff', effMuted ? 'Unmute' : 'Mute', () => convRowAction(c, 'mute'))}
              {it('archive', archived ? 'Unarchive' : 'Archive', () => convRowAction(c, 'archive'))}
              {c.type === 'DIRECT' && c.other_user_id && it('flag', 'Report', () => convRowAction(c, 'report'))}
              {it('trash', 'Clear chat', () => convRowAction(c, 'clear'))}
            </div>
          );
        })()}

        {railView === 'chats' && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input className="input" style={{ padding: '4px 8px', fontSize: 11, flex: 1 }} placeholder="New folder" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} />
            <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11 }} aria-label="Create folder" onClick={createFolder}><Icon name="plus" size={13} /></button>
          </div>
          {folders.map((f) => (
            <div key={f.id} style={{ fontSize: 12, padding: '3px 0', display: 'flex', justifyContent: 'space-between' }}>
              <span><Icon name="folder" size={13} className="inline-ic" /> {f.name} ({f.conversationIds?.length ?? 0})</span>
              {activeId && (
                <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 10 }}
                  onClick={() => assignFolder(f.id)}><Icon name="folderplus" size={11} className="inline-ic" /> chat</button>
              )}
            </div>
          ))}
          {activeId && folders.length > 0 && (
            <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => assignFolder(null)}>Remove from folder</button>
          )}
        </div>
        )}

        {railView === 'calls' && (
          <div style={{ flex: 1, overflowY: 'auto', marginTop: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, padding: '0 4px' }}>Call History</div>
            {!callHistory && <div className="muted" style={{ padding: 12, fontSize: 12 }}>Loading…</div>}
            {callHistory && callHistory.length === 0 && (
              <div className="muted" style={{ padding: 12, fontSize: 12, textAlign: 'center' }}>No calls yet</div>
            )}
            {(callHistory ?? []).map((c) => {
              const conv = conversations.find((cv) => cv.id === c.convId);
              const isOutgoing = c.callerId === meId;
              return (
                <div key={c.id} style={{
                  padding: '8px', borderRadius: 8, cursor: 'pointer',
                  display: 'flex', gap: 10, alignItems: 'center',
                }}
                  onClick={() => conv && openConversation(conv)}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--brand-light)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                  <div style={{
                    width: 36, height: 36, borderRadius: '50%',
                    background: isOutgoing ? 'var(--brand)' : '#ef4444',
                    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 14, flexShrink: 0,
                  }}>
                    {c.callType === 'VIDEO' ? <Icon name="video" size={16} /> : <Icon name="phone" size={16} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {conv ? convName(conv) : `Call #${c.id}`}
                    </div>
                    <div className="muted" style={{ fontSize: 11, display: 'flex', gap: 4, alignItems: 'center' }}>
                      <Icon name={isOutgoing ? 'forward2' : 'back'} size={11} />
                      {isOutgoing ? 'Outgoing' : 'Incoming'} · {c.callType === 'VIDEO' ? 'Video' : 'Voice'}
                      {c.isGroup ? ' · Group' : ''}
                    </div>
                    <div className="muted" style={{ fontSize: 10 }}>
                      {c.status === 'ENDED' && c.answeredAt && c.endedAt
                        ? `${Math.round((new Date(c.endedAt).getTime() - new Date(c.answeredAt).getTime()) / 1000)}s`
                        : c.status}
                      {' · '}{timeAgo(c.createdAt)}
                    </div>
                  </div>
                  {c.status === 'MISSED' && <Badge tone="danger">Missed</Badge>}
                  {c.status === 'ENDED' && c.answeredAt && <Badge tone="ok">Answered</Badge>}
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* ============ CHAT PANE ============ */}
      <div className="card chat-pane" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', background: wallpaper || undefined }}>
        {!activeConv ? (
          <div className="muted" style={{ margin: 'auto' }}>Select a conversation</div>
        ) : (
          <>
            {/* header */}
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', background: 'rgba(255,255,255,.9)', flexWrap: 'wrap' }}>
              <button className="icon-btn chat-back" title="Back to chats" onClick={() => setActiveId(null)} aria-label="Back to chats"><Icon name="back" size={18} /></button>
              <div style={{ cursor: 'pointer' }} onClick={() => otherMember && openProfile(otherMember.user_id)}>
                <Avatar name={convName(activeConv)} avatar={otherMember?.avatar_url ?? activeConv.avatar_url}
                  online={activeConv.type === 'DIRECT' ? !!otherPresence?.online : undefined} size={36} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <strong style={{ fontSize: 14, cursor: activeConv.type === 'DIRECT' ? 'pointer' : 'default' }}
                    onClick={() => otherMember && openProfile(otherMember.user_id)}>
                    {convName(activeConv)}
                  </strong>
                  {otherMember?.is_verified === 1 && <span title="Verified"><Icon name="badge" size={14} /></span>}
                  {isGroup && myRole === 'OWNER' && <span className="badge muted">owner</span>}
                  {isGroup && myRole === 'ADMIN' && <span className="badge muted">admin</span>}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {activeConv.type === 'DIRECT' && otherPresence
                    ? otherPresence.online
                      ? 'Active now'
                      : otherPresence.lastSeenAt
                        ? `Last seen ${timeAgo(otherPresence.lastSeenAt)}`
                        : 'Offline'
                    : isGroup
                      ? `${members.length} members`
                      : ''}
                  {typingUsers.size > 0 && <span style={{ color: 'var(--brand)' }}> · typing…</span>}
                  {recordingUser !== null && <span style={{ color: 'var(--brand)' }}> · <Icon name="mic" size={12} className="inline-ic" /> recording…</span>}
                </div>
              </div>
              <button className="btn btn-ghost icobtn" title="Voice call" style={iconBtn} onClick={() => startCall('VOICE')} aria-label="Voice call"><Icon name="phone" size={17} /></button>
              <button className="btn btn-ghost icobtn" title="Video call" style={iconBtn} onClick={() => startCall('VIDEO')} aria-label="Video call"><Icon name="video" size={17} /></button>
              <button className="btn btn-ghost icobtn" title="Chat settings" aria-label="Chat settings" style={iconBtn}
                onClick={openChatMenu}><Icon name="ellipsis" size={17} /></button>
              <button className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 12 }} aria-label="Chat details" onClick={() => setDetailsOpen(!detailsOpen)}><Icon name="info" size={16} /></button>
            </div>

            {/* unified chat settings menu */}
            {chatMenu && (() => {
              const MW = 240, MH = 420;
              const mx = Math.max(8, Math.min(chatMenu.x, window.innerWidth - MW - 8));
              const my = Math.max(8, Math.min(chatMenu.y, window.innerHeight - MH - 8));
              const conv = activeConv!;
              const muted = !!(conv.is_muted || conv.isMuted) &&
                (!(conv.muted_until || conv.mutedUntil) || new Date((conv.muted_until ?? conv.mutedUntil) as string) > new Date());
              const item = (icon: string, label: string, fn: () => void) => (
                <button key={label} className="msg-menu-item" onClick={() => { setChatMenu(null); setChatMenuMute(false); fn(); }}>
                  <Icon name={icon} size={16} />{label}
                </button>
              );
              return (
                <div className="msg-menu chat-menu-panel" style={{ left: mx, top: my, minWidth: MW, maxHeight: '70vh', overflowY: 'auto' }}
                  onClick={(e) => e.stopPropagation()}>
                  {otherMember && item('user', 'View Profile', () => openProfile(otherMember.user_id))}
                  {!isGroup && item('users', 'Create Group', () => setShowNewChat('group'))}
                  {otherMember && item('smile', 'Set Emoji', () => { setQuickEmojiOpen(true); setChatMenu(null); })}
                  {otherMember && item('edit', 'Edit Nickname', () => {
                    setNicknameVal(conv.nickname ?? ''); setNicknameOpen(true); setChatMenu(null);
                  })}
                  {chatMenuMute ? (
                    <>
                      <button className="msg-menu-item" onClick={() => setChatMenuMute(false)}>
                        <Icon name="back" size={16} />Mute notifications
                      </button>
                      {item('clock', 'For 1 hour', () => convAction('mute1h'))}
                      {item('clock', 'For 8 hours', () => convAction('mute8h'))}
                      {item('clock', 'For 24 hours', () => convAction('mute24h'))}
                      {item('belloff', 'Until I turn it back on', () => convAction('muteAlways'))}
                      {muted && item('bellring', 'Unmute', () => convAction('unmute'))}
                    </>
                  ) : (
                    <button className="msg-menu-item" onClick={(e) => { e.stopPropagation(); setChatMenuMute(true); }}>
                      <Icon name="belloff" size={16} />Mute notifications
                      {muted && <span className="badge" style={{ marginLeft: 'auto' }}>Muted</span>}
                      <Icon name="down" size={13} style={{ marginLeft: muted ? 6 : 'auto' }} />
                    </button>
                  )}
                  {otherMember && item(peerBlocked ? 'check' : 'ban', peerBlocked ? 'Unblock' : 'Block', () => toggleBlock())}
                  {otherMember && item(peerRestricted ? 'check' : 'eyeoff', peerRestricted ? 'Unrestrict' : 'Restrict', () => toggleRestrict())}
                  {item('eye', `Read Receipts: ${readReceipts === false ? 'OFF' : 'ON'}`, () => { toggleReadReceipts(); })}
                  {item('archive', conv.is_archived || conv.isArchived ? 'Unarchive Chat' : 'Archive Chat', () => convAction('archive'))}
                  {otherMember && item('flag', 'Report', () => {
                    setReportTarget({ id: otherMember.user_id, name: otherMember.display_name || otherMember.username });
                    setReportOpen(true); setChatMenu(null);
                  })}
                </div>
              );
            })()}

            {pinnedOpen && (
              <div style={{ borderBottom: '1px solid var(--border)', background: 'var(--brand-light)', padding: '8px 16px', maxHeight: 140, overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
                  Pinned messages <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 11 }} onClick={() => setPinnedOpen(false)}><Icon name="close" size={13} /></button>
                </div>
                {pinnedMsgs.length === 0 && <div className="muted" style={{ fontSize: 12 }}>No pinned messages</div>}
                {pinnedMsgs.map((m) => (
                  <div key={m.id} className="muted" style={{ fontSize: 12, padding: '2px 0', cursor: 'pointer' }}
                    onClick={() => document.querySelector(`[data-msg-id="${m.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                    <Icon name="pin" size={11} className="inline-ic" /> {m.sender_name}: {m.content || `[${m.msg_type}]`}
                  </div>
                ))}
              </div>
            )}
            {!pinnedOpen && pinnedMsgs.length > 0 && (
              <button type="button" className="pinned-banner" onClick={() => setPinnedOpen(true)}>
                <Icon name="pin" size={14} />
                <span className="pinned-banner-text">
                  {pinnedMsgs[0].sender_name}: {pinnedMsgs[0].content || `[${pinnedMsgs[0].msg_type}]`}
                </span>
                {pinnedMsgs.length > 1 && <span className="muted" style={{ fontSize: 11, flexShrink: 0 }}>+{pinnedMsgs.length - 1}</span>}
              </button>
            )}

            <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 4, position: 'relative' }}
              onScroll={(e) => {
                const el = e.currentTarget;
                setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 220);
              }}>
              {hasOlder && !searchResults && (
                <div style={{ textAlign: 'center', padding: '4px 0' }}>
                  <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={msgsLoadingOlder}
                    onClick={loadOlderMessages}>
                    {msgsLoadingOlder ? 'Loading…' : 'Load earlier messages'}
                  </button>
                </div>
              )}
              {msgsLoading && messages.length === 0 && !searchResults && (
                <div className="muted" style={{ textAlign: 'center', padding: 24 }}>Loading messages…</div>
              )}
              {!msgsLoading && !searchResults && messages.length === 0 && (
                <div className="muted" style={{ textAlign: 'center', padding: 24 }}>No messages yet — say hello!</div>
              )}
              {searchResults && searchResults.length === 0 && (
                <div className="muted" style={{ textAlign: 'center', padding: 24 }}>No messages match “{searchQ}”</div>
              )}
              {shown.map((m, i) => {
                const mine = m.sender_id === meId;
                const recalled = m.deleted_for_everyone === 1 || m.is_deleted === 1;
                const status = msgStatus(m);
                const senderMember = members.find((mm) => mm.user_id === m.sender_id);
                const prev = i > 0 ? shown[i - 1] : null;
                const sameDay = !!(prev?.created_at && m.created_at &&
                  new Date(prev.created_at).toDateString() === new Date(m.created_at).toDateString());
                const newDay = !sameDay && !!m.created_at;
                const sameSender = !!(prev && sameDay && prev.sender_id === m.sender_id);
                const firstOfGroup = !mine && isGroup && (!prev || prev.sender_id !== m.sender_id || !sameDay);
                return (
                  <Fragment key={m.id}>
                  {newDay && (
                    <div className="date-sep">
                      <span>{new Date(m.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </div>
                  )}
                  <div data-msg-id={m.id}
                    style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '70%', position: 'relative', marginTop: sameSender ? -4 : 0, paddingLeft: firstOfGroup ? 36 : 0 }}
                    onMouseEnter={() => setActionMsgId(m.id)} onMouseLeave={() => setActionMsgId(null)}
                    onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, msg: m }); }}
                    onTouchStart={(e) => {
                      const t = e.touches[0];
                      lpTimer.current = setTimeout(() => setContextMenu({ x: t.clientX, y: t.clientY, msg: m }), 450);
                    }}
                    onTouchEnd={() => { if (lpTimer.current) clearTimeout(lpTimer.current); }}
                    onTouchMove={() => { if (lpTimer.current) clearTimeout(lpTimer.current); }}>
                    {firstOfGroup && (
                      <div className="msg-avatar" style={{ position: 'absolute', left: 0, bottom: 0, background: 'var(--brand-light)', color: 'var(--brand-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, overflow: 'hidden' }}>
                        {m.sender_avatar
                          ? <SignedImage media={m.sender_avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : (m.sender_name || '?').charAt(0).toUpperCase()}
                      </div>
                    )}
                    {actionMsgId === m.id && !recalled && (
                      <div className="msg-toolbar" style={{ [mine ? 'left' : 'right']: 0 }}>
                        <button className="icobtn" title="React" aria-label="React to message"
                          onClick={() => { setReactFor(reactFor === m.id ? null : m.id); setActionMsgId(m.id); }}>
                          <Icon name="smileplus" size={17} />
                        </button>
                        <button className="icobtn" title="Reply" aria-label="Reply" onClick={() => { setReplyTo(m); setEditing(null); setActionMsgId(null); }}>
                          <Icon name="reply" size={16} />
                        </button>
                        <button className="icobtn" title="More options" aria-label="More options"
                          onClick={(e) => {
                            e.stopPropagation();
                            const r = e.currentTarget.getBoundingClientRect();
                            setContextMenu({ x: r.left, y: Math.max(8, r.top - 330), msg: m });
                            setActionMsgId(null);
                          }}>
                          <Icon name="ellipsis" size={17} />
                        </button>
                      </div>
                    )}
                    {reactFor === m.id && !recalled && (
                      <div className="reaction-picker" style={{ [mine ? 'left' : 'right']: 0 }}>
                        {QUICK_REACTIONS.map((e) => (
                          <button key={e} onClick={() => reactTo(m, e)} aria-label={`React ${e}`}>{e}</button>
                        ))}
                      </div>
                    )}
                    <div style={{
                      background: recalled ? 'var(--border)' : mine ? 'var(--bubble-out)' : 'var(--surface-2)',
                      color: recalled ? 'var(--muted)' : mine ? 'var(--bubble-out-ink)' : 'var(--ink)',
                      borderRadius: recalled ? 12 : mine ? '18px 18px 4px 18px' : '18px 18px 18px 4px', padding: '8px 12px', fontSize: 14,
                      border: m.is_announcement === 1 ? '2px solid #f59e0b' : undefined,
                    }}>
                      {recalled ? <i>Message recalled</i> : (
                        <>
                          {m.is_announcement === 1 && <div style={{ fontSize: 11, fontWeight: 700, color: '#b45309' }}><Icon name="megaphone" size={12} className="inline-ic" /> Announcement</div>}
                          {m.is_silent === 1 && <div style={{ fontSize: 10 }} className="muted">silent</div>}
                          {m.pinned === 1 && <div style={{ fontSize: 10 }}><Icon name="pin" size={11} /></div>}
                          {!mine && isGroup && (
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--brand)', marginBottom: 2 }}>
                              {m.sender_name}
                              {senderMember?.role === 'ADMIN' && <span className="muted"> · admin</span>}
                              {senderMember?.role === 'OWNER' && <span className="muted"> · owner</span>}
                            </div>
                          )}
                          {m.reply_content && (
                            <div className="muted" style={{ fontSize: 12, borderLeft: '2px solid var(--brand)', paddingLeft: 6, marginBottom: 4 }}>
                              <Icon name="reply" size={11} className="inline-ic" /> {m.reply_sender_name}: {m.reply_content}
                            </div>
                          )}
                          {m.forwarded_from_id && <div className="muted" style={{ fontSize: 10 }}>Forwarded</div>}
                          {m.msg_type === 'IMAGE' && m.media_id && (
                            <SignedImage media={`/api/media/${m.media_id}/content`} alt="" style={{ maxWidth: 280, borderRadius: 8, display: 'block', marginBottom: 4 }} />
                          )}
                          {m.msg_type === 'VIDEO' && m.media_id && (
                            <SignedVideo media={m.media_id} style={{ maxWidth: 280, borderRadius: 8, display: 'block', marginBottom: 4 }} />
                          )}
                          {(m.msg_type === 'VOICE' || m.msg_type === 'AUDIO') && m.media_id && (
                            <SignedAudio media={m.media_id} style={{ display: 'block', marginBottom: 4, maxWidth: 260 }} />
                          )}
                          {m.msg_type === 'LOCATION' || m.msg_type === 'LIVE_LOCATION' ? (
                            <div style={{ fontSize: 13 }}>
                              <Icon name="pinmap" size={12} className="inline-ic" /> {m.location_name || 'Location'}
                              {m.location_lat != null && <div className="muted" style={{ fontSize: 11 }}>{m.location_lat}, {m.location_lng}</div>}
                              {m.msg_type === 'LIVE_LOCATION' && <div className="muted" style={{ fontSize: 10 }}>Live location</div>}
                            </div>
                          ) : m.msg_type !== 'IMAGE' && m.msg_type !== 'VIDEO' && m.msg_type !== 'VOICE' && m.msg_type !== 'AUDIO' ? (
                            <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.content}</span>
                          ) : null}
                          {m.msg_type === 'CONTACT' && (
                            <div style={{ fontSize: 13 }}><Icon name="user" size={12} className="inline-ic" /> Contact shared{m.contact_user_id ? ` (user #${m.contact_user_id})` : ''}</div>
                          )}
                          {(m.msg_type === 'PRODUCT' || m.msg_type === 'ORDER' || m.msg_type === 'MINIAPP' || m.msg_type === 'PAYMENT_REQUEST' || m.msg_type === 'BUSINESS_CARD') && (
                            <div style={{ fontSize: 13 }}>
                              {m.msg_type === 'PRODUCT' && <Icon name="bag" size={12} className="inline-ic" />}{m.msg_type === 'ORDER' && <Icon name="package" size={12} className="inline-ic" />}
                              {m.msg_type === 'MINIAPP' && <Icon name="grid" size={12} className="inline-ic" />}{m.msg_type === 'PAYMENT_REQUEST' && <Icon name="card" size={12} className="inline-ic" />}
                              {m.msg_type === 'BUSINESS_CARD' && <Icon name="building" size={12} className="inline-ic" />}
                              {m.content || m.msg_type}
                              {m.ref_id && <span className="muted" style={{ fontSize: 11 }}> · ref #{m.ref_id}</span>}
                            </div>
                          )}
                          {m.msg_type === 'FILE' && m.media_id && (
                            <div style={{ fontSize: 13 }}><Icon name="file" size={12} className="inline-ic" /> {m.content || 'File'}
                              {' '}<a href={`/api/media/${m.media_id}/content`} style={{ color: 'inherit' }}>Download</a></div>
                          )}
                          {m.is_edited === 1 && <span className="muted" style={{ fontSize: 11 }}> (edited)</span>}
                          {m.thread_root_id && (
                            <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 10, marginLeft: 6 }}
                              onClick={() => openThread(messages.find((x) => x.id === m.thread_root_id) || ({ id: m.thread_root_id } as Message))}>
                              <Icon name="msg" size={12} className="inline-ic" /> thread
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    {/* reaction badges */}
                    {!recalled && (msgReactions[m.id]?.length ?? 0) > 0 && (
                      <div style={{ display: 'flex', gap: 4, marginTop: -10, position: 'relative', zIndex: 2 }}>
                        {msgReactions[m.id].map((r) => (
                          <button key={r.emoji} className="reaction-badge" title={r.users || ''}
                            style={myReact[m.id] === r.emoji || r.mine === 1 ? { borderColor: 'var(--brand)', background: 'var(--brand-light)' } : undefined}
                            onClick={() => reactTo(m, r.emoji)}>
                            {r.emoji}{Number(r.count) > 1 ? ` ${r.count}` : ''}
                          </button>
                        ))}
                      </div>
                    )}
                    {/* poll render */}
                    {m.poll_id && polls[m.id] && !recalled && (
                      <div id={`poll-${m.id}`} style={{
                        marginTop: 6, background: '#fff', border: '1px solid var(--border)',
                        borderRadius: 10, padding: '8px 10px', fontSize: 13, maxWidth: 280,
                      }}>
                        <div style={{ fontWeight: 600, marginBottom: 6 }}>
                          {polls[m.id].isQuiz ? <Icon name="help" size={13} className="inline-ic" /> : <Icon name="chart" size={13} className="inline-ic" />}{polls[m.id].question}
                        </div>
                        {polls[m.id].options.map((o) => {
                          const total = polls[m.id].options.reduce((s, x) => s + Number(x.votes), 0) || 1;
                          const pct = Math.round((Number(o.votes) / total) * 100);
                          return (
                            <button key={o.id} style={{
                              display: 'block', width: '100%', textAlign: 'left', border: 'none',
                              background: o.myVote ? 'var(--brand-light)' : '#f3f4f6',
                              borderRadius: 6, padding: '6px 8px', marginBottom: 4, cursor: 'pointer', fontSize: 12,
                              position: 'relative', overflow: 'hidden',
                            }} onClick={() => votePoll(m.id, polls[m.id]!.allowMultiple ? [o.id] : [o.id])}>
                              <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, background: 'var(--brand)', opacity: 0.15 }} />
                              <span style={{ position: 'relative' }}>{o.myVote && <Icon name="check" size={12} className="inline-ic" />}{o.text} · {o.votes} ({pct}%)</span>
                            </button>
                          );
                        })}
                        {polls[m.id].isQuiz && polls[m.id].correctOptionId != null &&
                          polls[m.id].options.some((o) => o.myVote) && (
                          <div style={{ fontSize: 11, marginTop: 4 }}>
                            Correct: {polls[m.id].options.find((o) => o.id === polls[m.id]!.correctOptionId)?.text}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="muted" style={{ fontSize: 11, marginTop: 2, textAlign: 'right' }}>
                      {mine && status && (
                        <span style={{ color: status === 'read' ? 'var(--brand)' : undefined, fontWeight: status === 'read' ? 700 : 400, marginRight: 4 }}>
                          {status === 'sent' ? 'Sent' : status === 'delivered' ? 'Delivered' : status === 'read' ? 'Seen' : ''}
                        </span>
                      )}
                      {!mine && m.sender_name ? `${m.sender_name} · ` : ''}
                      {m.created_at ? new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' }) : ''}
                    </div>
                  </div>
                  </Fragment>
                );
              })}
              {pending.map((p) => (
                <div key={p.clientMsgId} style={{ alignSelf: 'flex-end', maxWidth: '70%' }}>
                  <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', borderRadius: 12, padding: '8px 12px', fontSize: 14, opacity: 0.9 }}>
                    {p.content}
                    <div className="muted" style={{ fontSize: 10, textAlign: 'right' }}>
                      {p.failed ? 'Failed · ' : 'Queued · '}
                      <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 11 }} onClick={() => retryPending(p)}>Retry</button>
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            {showScrollBtn && (
              <button className="msg-scroll-btn" aria-label="Scroll to latest message"
                onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                <Icon name="down" size={18} />
              </button>
            )}

            {/* unified message context menu */}
            {contextMenu && (() => {
              const cm = contextMenu.msg;
              const recalled = cm.deleted_for_everyone === 1 || cm.is_deleted === 1;
              type Item = { icon: string; label: string; fn: () => void; danger?: boolean; sep?: boolean };
              const items: Item[] = recalled ? [] : [
                { icon: 'reply', label: 'Reply', fn: () => { setReplyTo(cm); setEditing(null); } },
                { icon: 'forward', label: 'Forward', fn: () => setForwardMsg(cm) },
                { icon: 'copy', label: 'Copy', fn: () => copyMessage(cm) },
                { icon: 'msg', label: 'Thread', fn: () => openThread(cm) },
                { icon: 'smileplus', label: 'React', fn: () => setReactFor(cm.id) },
                { icon: cm.pinned ? 'pinoff' : 'pin', label: cm.pinned ? 'Unpin' : 'Pin', fn: () => msgAction(() => apiFetch(`/chat/messages/${cm.id}/pin`, { method: 'POST' })), sep: true },
                { icon: 'star', label: 'Save', fn: () => msgAction(() => apiFetch(`/chat/messages/${cm.id}/favorite`, { method: 'POST' })) },
              ];
              if (cm.sender_id === meId && !recalled) {
                items.push(
                  { icon: 'edit', label: 'Edit', fn: () => { setEditing(cm); setDraft(cm.content || ''); }, sep: true },
                  { icon: 'undo', label: 'Delete for everyone', fn: () => msgAction(() => apiFetch(`/chat/messages/${cm.id}/recall`, { method: 'POST' })) },
                );
              }
              items.push({ icon: 'trash', label: 'Delete for me', fn: () => msgAction(() => apiFetch(`/chat/messages/${cm.id}`, { method: 'DELETE' })), danger: true });
              if (cm.poll_id) items.splice(4, 0, { icon: 'chart', label: 'Vote', fn: () => { const el = document.getElementById(`poll-${cm.id}`); el?.scrollIntoView({ behavior: 'smooth' }); } });
              const MW = 210, MH = Math.min(items.length * 38 + 16, 380);
              const mx = Math.max(8, Math.min(contextMenu.x, window.innerWidth - MW - 8));
              const my = Math.max(8, Math.min(contextMenu.y, window.innerHeight - MH - 8));
              return (
              <div className="msg-menu" style={{ left: mx, top: my, minWidth: MW }}
                onClick={(e) => e.stopPropagation()}>
                {items.map((it) => (
                  <Fragment key={it.label}>
                    {it.sep && <div className="msg-menu-sep" />}
                    <button className={`msg-menu-item${it.danger ? ' danger' : ''}`}
                      onClick={() => { setContextMenu(null); it.fn(); }}>
                      <Icon name={it.icon} size={15} />{it.label}
                    </button>
                  </Fragment>
                ))}
              </div>
              );
            })()}

            {replyTo && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 16px', background: 'var(--brand-light)', fontSize: 13 }}>
                <span className="muted">Replying to {replyTo.sender_name}: {replyTo.content}</span>
                <button className="btn btn-ghost" style={{ padding: '0 8px' }} onClick={() => setReplyTo(null)}><Icon name="close" size={13} /></button>
              </div>
            )}
            {editing && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 16px', background: '#fff8e1', fontSize: 13 }}>
                <span className="muted">Editing message</span>
                <button className="btn btn-ghost" style={{ padding: '0 8px' }} onClick={() => { setEditing(null); setDraft(''); }}><Icon name="close" size={13} /></button>
              </div>
            )}
            {threadRoot && (
              <div style={{ borderTop: '2px solid var(--brand)', background: '#f8fafc', maxHeight: 220, overflowY: 'auto', padding: '8px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  <Icon name="msg" size={12} className="inline-ic" /> Thread — {threadRoot.sender_name}: {threadRoot.content}
                  <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 11 }} onClick={() => { setThreadRoot(null); setThreadMsgs([]); }}><Icon name="close" size={13} /></button>
                </div>
                {threadMsgs.filter((m) => m.id !== threadRoot.id).map((m) => (
                  <div key={m.id} style={{ fontSize: 12, padding: '3px 0' }}>
                    <strong>{m.sender_name}:</strong> {m.content || `[${m.msg_type}]`}
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <input className="input" style={{ padding: '5px 8px', fontSize: 12, flex: 1 }} placeholder="Reply in thread…"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
                        const val = (e.target as HTMLInputElement).value;
                        (e.target as HTMLInputElement).value = '';
                        await apiFetch(`/chat/conversations/${activeId}/messages`, {
                          method: 'POST',
                          body: JSON.stringify({ msgType: 'TEXT', content: val, threadRootId: threadRoot.id, clientMsgId: crypto.randomUUID() }),
                        });
                        loadThreadMsgs(); loadMessages(activeId!);
                      }
                    }} />
                </div>
              </div>
            )}
            {error && <div className="error-text" style={{ padding: '0 16px' }}>{error}</div>}

            {reqPendingActive && (
              <div className="request-bar">
                <Icon name="mail" size={16} />
                <span style={{ flex: 1, fontSize: 13, minWidth: 0 }}>
                  <strong>Message request</strong> — accept it to reply to {convName(activeConv)}.
                </span>
                <button className="btn" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => respondRequest(activeConv!, true)}>Accept</button>
                <button className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => respondRequest(activeConv!, false)}>Delete</button>
                {activeConv!.other_user_id ? (
                  <button className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 12 }} onClick={async () => {
                    await respondRequest(activeConv!, false, true);
                    apiFetch(`/friends/report/${activeConv!.other_user_id}`, {
                      method: 'POST', body: JSON.stringify({ reason: 'SPAM', details: 'Message request marked as spam' }),
                    }).catch(() => {});
                  }}>Report spam</button>
                ) : null}
              </div>
            )}
            {!reqPendingActive && (<>
            {/* composer */}
            <div className="composer-pill">
              <div style={{ position: 'relative' }}>
                <button className="btn btn-ghost icobtn" style={iconBtn} title="Attach" aria-label="Attach file"
                  onClick={() => { setAttachOpen(!attachOpen); setEmojiOpen(false); setPollCreator(null); }}><Icon name="attach" size={17} /></button>
                {attachOpen && (
                  <div style={{ position: 'absolute', bottom: 36, left: 0, background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: 8, zIndex: 50, boxShadow: '0 4px 16px rgba(0,0,0,.15)', minWidth: 160 }}>
                    <label style={{ display: 'block', padding: '6px 8px', fontSize: 13, cursor: 'pointer' }}>
                      <Icon name="image" size={14} className="inline-ic" /> Photo/Video/File
                      <input type="file" style={{ display: 'none' }}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAndSend(f); setAttachOpen(false); }} />
                    </label>
                    <button style={menuItem} onClick={() => { setPollCreator({ question: '', options: ['', ''], allowMultiple: false, isQuiz: false }); setAttachOpen(false); setEmojiOpen(false); }}><Icon name="chart" size={14} className="inline-ic" /> Poll / Quiz</button>
                    <button style={menuItem} onClick={() => { setScheduleOpen(!scheduleOpen); setAttachOpen(false); }}><Icon name="calendar" size={14} className="inline-ic" /> Schedule</button>
                    <button style={menuItem} onClick={() => send({ silent: true })} disabled={!draft.trim()}><Icon name="belloff" size={14} className="inline-ic" /> Send silently</button>
                    <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0' }} />
                    <button style={menuItem} onClick={() => { shareLocation(false); setAttachOpen(false); }}><Icon name="pinmap" size={14} className="inline-ic" /> Share location</button>
                    <button style={menuItem} onClick={() => { shareLocation(true); setAttachOpen(false); }}><Icon name="nav" size={14} className="inline-ic" /> Share live location (30 min)</button>
                    <button style={menuItem} onClick={() => { shareContact(); setAttachOpen(false); }}><Icon name="user" size={14} className="inline-ic" /> Share contact</button>
                    <button style={menuItem} onClick={() => { shareRef('PRODUCT'); setAttachOpen(false); }}><Icon name="bag" size={14} className="inline-ic" /> Share product…</button>
                    <button style={menuItem} onClick={() => { shareRef('ORDER'); setAttachOpen(false); }}><Icon name="package" size={14} className="inline-ic" /> Share order…</button>
                    <button style={menuItem} onClick={() => { shareRef('MINIAPP'); setAttachOpen(false); }}><Icon name="grid" size={14} className="inline-ic" /> Share mini app…</button>
                    <button style={menuItem} onClick={() => { shareRef('PAYMENT'); setAttachOpen(false); }}><Icon name="card" size={14} className="inline-ic" /> Payment request…</button>
                    <button style={menuItem} onClick={() => { shareRef('BUSINESS_CARD'); setAttachOpen(false); }}><Icon name="building" size={14} className="inline-ic" /> Business card…</button>
                    <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0' }} />
                    <button style={{ ...menuItem, opacity: 0.45 }} disabled title="GIF provider not configured"><Icon name="image" size={14} className="inline-ic" /> GIF — unavailable</button>
                    <button style={{ ...menuItem, opacity: 0.45 }} disabled title="Sticker packs not configured"><Icon name="smile" size={14} className="inline-ic" /> Stickers — unavailable</button>
                  </div>
                )}
              </div>
              {recording ? (
                <button className="btn" style={{ background: '#dc2626' }} onClick={stopVoiceRecording}><Icon name="send" size={14} className="inline-ic" /> Stop & send</button>
              ) : (
                <button className="btn btn-ghost icobtn" style={iconBtn} title="Voice message" aria-label="Voice message" onClick={startVoiceRecording}><Icon name="mic" size={17} /></button>
              )}
              <div style={{ position: 'relative' }}>
                <button className="btn btn-ghost icobtn" style={iconBtn} title="Emoji" aria-label="Emoji"
                  onClick={() => { setEmojiOpen(!emojiOpen); setAttachOpen(false); setPollCreator(null); }}><Icon name="smile" size={17} /></button>
                {emojiOpen && (
                  <div className="emoji-picker" style={{ position: 'absolute', bottom: 36, left: 0, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 8, zIndex: 50, boxShadow: 'var(--shadow-3)', width: 320, maxHeight: 300, overflowY: 'auto' }}>
                    {(emojiLib?.EMOJI_CATEGORIES ?? []).map((cat) => (
                      <div key={cat.label}>
                        <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', padding: '6px 4px 2px' }}>{cat.label}</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 1 }}>
                          {cat.emojis.map((e) => (
                            <button key={e} title={e} aria-label={`Insert ${e}`}
                              style={{ border: 'none', background: 'none', fontSize: 18, cursor: 'pointer', padding: 3, borderRadius: 6 }}
                              onMouseEnter={(ev) => { (ev.target as HTMLElement).style.background = 'var(--surface-2)'; }}
                              onMouseLeave={(ev) => { (ev.target as HTMLElement).style.background = 'none'; }}
                              onClick={() => { insertEmojiAtCursor(e); setEmojiOpen(false); }}>{e}</button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {mentionQuery !== null && mentionCandidates.length > 0 && (
                <div style={{ position: 'absolute', bottom: '100%', left: 12, right: 12, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', zIndex: 30, maxHeight: 200, overflowY: 'auto' }}>
                  {mentionCandidates.map((m, i) => (
                    <button key={m.user_id} type="button"
                      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px 12px', border: 'none', background: i === mentionIdx ? 'var(--brand-light)' : 'transparent', cursor: 'pointer', textAlign: 'left', fontSize: 13 }}
                      onMouseDown={(e) => { e.preventDefault(); pickMention(m); }}
                      onMouseEnter={() => setMentionIdx(i)}>
                      <Avatar name={m.display_name || m.username} avatar={m.avatar_url} size={26} />
                      <span><strong>{m.display_name || m.username}</strong> <span className="muted">@{m.username}</span></span>
                    </button>
                  ))}
                </div>
              )}
              <textarea ref={composerRef} className="input composer-input" rows={1}
                placeholder={editing ? 'Edit message…' : recording ? 'Recording…' : 'Type a message… ( @ to mention )'}
                value={draft} disabled={recording}
                onChange={(e) => { setDraft(e.target.value); emitTyping(); saveDraftSoon(); autosizeComposer(); detectMention(e.target.value); }}
                onKeyDown={(e) => {
                  if (mentionQuery !== null && mentionCandidates.length > 0) {
                    if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIdx((i) => (i + 1) % mentionCandidates.length); return; }
                    if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIdx((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length); return; }
                    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mentionCandidates[mentionIdx]); return; }
                    if (e.key === 'Escape') { setMentionQuery(null); return; }
                  }
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
                }} />
              {scheduleOpen && (
                <input className="input" type="datetime-local" style={{ width: 190, fontSize: 12 }}
                  value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
              )}
              {draft.trim() || editing || (scheduleOpen && scheduleAt) ? (
                <button className="send-btn" aria-label={editing ? 'Save edit' : 'Send message'} title={editing ? 'Save edit' : 'Send'}
                  onClick={() => scheduleOpen && scheduleAt ? send({ scheduledAt: new Date(scheduleAt).toISOString() }) : send()}
                  disabled={!draft.trim() && !editing}>
                  {scheduleOpen ? <Icon name="calendar" size={17} /> : <Icon name="send" size={17} />}
                </button>
              ) : (
                <button className="send-btn quick-react-btn" aria-label={`Quick react ${quickEmojiChar}`}
                  title={`Send ${quickEmojiChar}`}
                  onClick={sendQuickEmoji}>
                  <span style={{ fontSize: 18, lineHeight: 1 }}>{quickEmojiChar}</span>
                </button>
              )}
            </div>

            {/* poll creator */}
            {pollCreator && (
              <div style={{ borderTop: '1px solid var(--border)', padding: 12, background: '#f8fafc' }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Create {pollCreator.isQuiz ? 'quiz' : 'poll'}</div>
                <input className="input" style={{ width: '100%', marginBottom: 6, fontSize: 13 }} placeholder="Question"
                  value={pollCreator.question} onChange={(e) => setPollCreator({ ...pollCreator, question: e.target.value })} />
                {pollCreator.options.map((o, i) => (
                  <input key={i} className="input" style={{ width: '100%', marginBottom: 4, fontSize: 13 }} placeholder={`Option ${i + 1}`}
                    value={o} onChange={(e) => {
                      const opts = [...pollCreator.options]; opts[i] = e.target.value;
                      setPollCreator({ ...pollCreator, options: opts });
                    }} />
                ))}
                <div style={{ display: 'flex', gap: 12, fontSize: 12, marginBottom: 8 }}>
                  <label><input type="checkbox" checked={pollCreator.allowMultiple}
                    onChange={(e) => setPollCreator({ ...pollCreator, allowMultiple: e.target.checked })} /> Multiple answers</label>
                  <label><input type="checkbox" checked={pollCreator.isQuiz}
                    onChange={(e) => setPollCreator({ ...pollCreator, isQuiz: e.target.checked })} /> Quiz mode</label>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn" style={{ fontSize: 12 }} disabled={pollCreator.options.filter((o) => o.trim()).length < 2 || !pollCreator.question.trim()}
                    onClick={() => {
                      setDraft('');
                      send({ poll: pollCreator });
                    }}>Send poll</button>
                  <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setPollCreator(null)}>Cancel</button>
                </div>
              </div>
            )}
            </>)}
          </>
        )}

      </div>

      {/* ============ DETAILS PANEL (4th column) ============ */}
      {detailsOpen && activeConv && (
          <div className="card chat-details">
            <div className="details-head">
              <span>Chat info</span>
              <button className="btn btn-ghost icobtn" aria-label="Close chat details" onClick={() => setDetailsOpen(false)}><Icon name="close" size={15} /></button>
            </div>

            {/* profile summary — always visible at top */}
            <div className="details-profile">
              <Avatar name={convName(activeConv)} avatar={otherMember?.avatar_url ?? activeConv.avatar_url} size={56} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {convName(activeConv)}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {activeConv.type === 'DIRECT'
                    ? (otherPresence?.online ? 'Active now' : otherPresence?.lastSeenAt ? `Last seen ${timeAgo(otherPresence.lastSeenAt)}` : 'Offline')
                    : `${members.length} members`}
                  {otherMember?.username ? ` · @${otherMember.username}` : ''}
                </div>
              </div>
              {activeConv.type === 'DIRECT' && otherMember && (
                <button className="btn" style={{ fontSize: 12, flexShrink: 0 }} onClick={() => openProfile(otherMember.user_id)}>View profile</button>
              )}
            </div>
            {(activeConv.description || activeConv.disappearing_seconds) && (
              <div style={{ padding: '0 14px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {activeConv.description && <div className="muted" style={{ fontSize: 12 }}>{activeConv.description}</div>}
                {!!activeConv.disappearing_seconds && (
                  <div className="muted" style={{ fontSize: 12 }}>Disappearing messages: {Math.round(activeConv.disappearing_seconds / 60)} min</div>
                )}
              </div>
            )}

            <div className="details-tabs" role="tablist">
              {(['info', 'media', 'files', 'links', 'members', 'calls', 'scheduled', 'security', 'settings'] as const).map((t) => (
                <button key={t} role="tab" aria-selected={detailsTab === t}
                  className={detailsTab === t ? 'active' : ''}
                  onClick={() => setDetailsTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
              ))}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 12, fontSize: 13 }}>
              {detailsTab === 'info' && (
                <div>
                  {isGroup && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontWeight: 600, marginBottom: 6 }}>Group settings</div>
                      {(myRole === 'OWNER' || myRole === 'ADMIN') && (
                        <>
                          <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={announce}><Icon name="megaphone" size={14} className="inline-ic" /> Post announcement</button>
                          <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={createInviteLink}>🔗 Create invite link</button>
                          {myRole === 'OWNER' && (
                            <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={toggleApproval}>
                              {activeConv.require_approval === 1 ? 'Approval required (tap to disable)' : 'Require approval to join'}
                            </button>
                          )}
                          {joinRequests.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                              <div style={{ fontWeight: 600, fontSize: 12 }}>Join requests ({joinRequests.length})</div>
                              {joinRequests.map((r) => (
                                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 12 }}>
                                  <span>{r.display_name || r.username}</span>
                                  <span>
                                    <button className="btn" style={{ padding: '2px 8px', fontSize: 11, marginRight: 4 }} onClick={() => decideJoin(r.id, true)}><Icon name="check" size={12} /></button>
                                    <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => decideJoin(r.id, false)}><Icon name="close" size={13} /></button>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {!isGroup && (
                    <div className="muted" style={{ fontSize: 12 }}>
                      Direct chat — shared media, files and members are in the tabs above.
                    </div>
                  )}
                </div>
              )}
              {detailsTab === 'media' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {convMedia.media.map((m) => (
                    <div key={m.id}>
                      {m.msgType === 'IMAGE'
                        ? <SignedImage media={`/api/media/${m.mediaId}/content`} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 6 }} />
                        : <div className="muted" style={{ fontSize: 11, padding: 8 }}>{m.msgType}</div>}
                    </div>
                  ))}
                  {convMedia.media.length === 0 && <div className="muted" style={{ gridColumn: '1/-1' }}>No media yet</div>}
                </div>
              )}
              {detailsTab === 'files' && (
                <div>
                  {convMedia.files.map((m) => (
                    <div key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                      <Icon name="file" size={12} className="inline-ic" /> {m.content || 'File'} — {m.senderName} · {timeAgo(m.createdAt)}
                    </div>
                  ))}
                  {convMedia.files.length === 0 && <div className="muted">No files</div>}
                </div>
              )}
              {detailsTab === 'links' && (
                <div>
                  {convMedia.links.map((m) => (
                    <div key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                      <a href={m.url} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{m.url}</a>
                      <div className="muted">{m.senderName} · {timeAgo(m.createdAt)}</div>
                    </div>
                  ))}
                  {convMedia.links.length === 0 && <div className="muted">No links</div>}
                </div>
              )}
              {detailsTab === 'members' && (
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <input className="input" style={{ padding: '5px 8px', fontSize: 12, flex: 1 }} placeholder="Search or user ID to add" value={memberSearchQ} onChange={(e) => setMemberSearchQ(e.target.value)} />
                    <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: 11 }} onClick={searchMembers}><Icon name="search" size={13} /></button>
                    {(myRole === 'OWNER' || myRole === 'ADMIN') && (
                      <button className="btn" style={{ padding: '4px 8px', fontSize: 11 }} aria-label="Add member" onClick={addMemberById}><Icon name="userplus" size={13} /></button>
                    )}
                  </div>
                  {members.map((m) => (
                    <div key={m.user_id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                      <Avatar name={m.display_name} avatar={m.avatar_url} online={onlineMap[m.user_id] ?? !!m.is_online} size={30} />
                      <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => openProfile(m.user_id)}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{m.display_name || m.username}</div>
                        <div className="muted" style={{ fontSize: 11 }}>{m.username} · {m.role.toLowerCase()}</div>
                      </div>
                      {myRole === 'OWNER' && m.role !== 'OWNER' && m.user_id !== meId && (
                        <span>
                          <button className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: 10 }} onClick={() => setRole(m.user_id, m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN')}>
                            {m.role === 'ADMIN' ? 'demote' : 'admin'}
                          </button>
                          <button className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: 10, color: '#dc2626' }} onClick={() => removeMember(m.user_id)}><Icon name="close" size={13} /></button>
                        </span>
                      )}
                      {(myRole === 'OWNER' || myRole === 'ADMIN') && m.user_id !== meId && myRole !== 'OWNER' && (
                        <button className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: 10, color: '#dc2626' }} onClick={() => removeMember(m.user_id)}><Icon name="close" size={13} /></button>
                      )}
                    </div>
                  ))}
                  {invites.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>Invite links</div>
                      {invites.map((i) => (
                        <div key={i.id} style={{ fontSize: 11, padding: '3px 0', display: 'flex', justifyContent: 'space-between' }}>
                          <span className="muted">{i.token.slice(0, 12)}… · used {i.useCount}{i.maxUses ? `/${i.maxUses}` : ''}</span>
                          {!i.revokedAt && <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 10 }}
                            onClick={async () => { await apiFetch(`/chat/conversations/${activeId}/invites/${i.id}`, { method: 'DELETE' }); refreshConvExtras(activeId!); }}>revoke</button>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {detailsTab === 'calls' && (
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <button className="btn" style={{ fontSize: 12 }} onClick={() => startCall('VOICE')}><Icon name="phone" size={13} className="inline-ic" /> Voice</button>
                    <button className="btn" style={{ fontSize: 12 }} onClick={() => startCall('VIDEO')}><Icon name="video" size={13} className="inline-ic" /> Video</button>
                  </div>
                  {!callHistory && <div className="muted">Loading…</div>}
                  {callHistory && callHistory.filter((c) => c.convId === activeId).length === 0 &&
                    <div className="muted">No calls in this chat yet</div>}
                  {(callHistory ?? []).filter((c) => c.convId === activeId).map((c) => (
                    <div key={c.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                      <span>{c.callType === 'VIDEO' ? <Icon name="video" size={13} className="inline-ic" /> : <Icon name="phone" size={13} className="inline-ic" />} {c.isGroup ? 'Group ' : ''}{c.callType === 'VIDEO' ? 'video' : 'voice'} call
                        {c.callerId === meId ? ' (you)' : ''} · {c.callerName}</span>
                      <span className="muted">{c.status}{c.answeredAt ? ` · ${timeAgo(c.answeredAt)}` : ` · ${timeAgo(c.createdAt)}`}</span>
                    </div>
                  ))}
                  <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
                    Signaling & history are real; audio/video media requires WebRTC + TURN configuration (not yet deployed).
                  </div>
                </div>
              )}
              {detailsTab === 'scheduled' && (
                <div>
                  {scheduledList.length === 0 && <div className="muted">No scheduled messages</div>}
                  {scheduledList.map((s) => (
                    <div key={s.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span><Icon name="calendar" size={12} className="inline-ic" /> {s.contentPreview || `[${s.msgType}]`}<br /><span className="muted">{s.sendAt ? new Date(s.sendAt).toLocaleString() : ''}</span></span>
                      <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => cancelScheduled(s.id)}>Cancel</button>
                    </div>
                  ))}
                </div>
              )}
              {detailsTab === 'security' && (
                <div style={{ fontSize: 12 }}>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Encryption devices (this account)</div>
                  <button className="btn" style={{ fontSize: 12, marginBottom: 8 }} disabled={encBusy} onClick={registerEncDevice}>
                    {encBusy ? 'Working…' : '+ Register this device'}
                  </button>
                  {!encDevices && <div className="muted">Loading…</div>}
                  {(encDevices ?? []).map((d) => (
                    <div key={d.id} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{d.label || d.deviceId}<br /><span className="muted" style={{ fontSize: 10 }}>{String(d.fingerprint).slice(0, 20)}… {d.verifiedAt ? '· verified' : ''}</span></span>
                      <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11, color: '#dc2626' }} onClick={() => revokeEncDevice(d.id)}>Revoke</button>
                    </div>
                  ))}
                  {encDevices && encDevices.length === 0 && <div className="muted">No devices registered</div>}
                  {activeConv.type === 'DIRECT' && otherMember && (
                    <>
                      <div style={{ fontWeight: 600, margin: '12px 0 6px' }}>@{otherMember.username} devices</div>
                      {(peerDevices ?? []).map((d) => (
                        <div key={d.id} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>{d.label || d.deviceId}<br /><span className="muted" style={{ fontSize: 10 }}>{String(d.fingerprint).slice(0, 20)}… {d.verifiedAt ? '· verified' : ''}</span></span>
                          {!d.verifiedAt && (
                            <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => verifyPeerDevice(d.deviceId)}>Verify</button>
                          )}
                        </div>
                      ))}
                      {peerDevices && peerDevices.length === 0 && <div className="muted">No devices registered</div>}
                    </>
                  )}
                  <div className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                    Device registry + wrapped key packages are implemented. Message bodies are <strong>not yet end-to-end encrypted</strong> — a reviewed protocol (Signal-style X3DH + Double Ratchet) is required before claiming E2EE.
                  </div>
                </div>
              )}
              {detailsTab === 'settings' && (
                <div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Notifications</div>
                  {(['ALL', 'MENTIONS', 'NONE'] as const).map((mode) => (
                    <label key={mode} style={{ display: 'flex', gap: 8, padding: '4px 0', fontSize: 13 }}>
                      <input type="radio" name="notify" checked={(activeConv.notify_mode || activeConv.notifyMode) === mode}
                        onChange={() => setPref(activeId!, { notifyMode: mode })} />
                      {mode === 'ALL' ? 'All messages' : mode === 'MENTIONS' ? 'Mentions only' : 'None'}
                    </label>
                  ))}
                  <div style={{ fontWeight: 600, margin: '12px 0 8px' }}>Wallpaper</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {WALLPAPERS.map((w) => (
                      <button key={w || 'none'} onClick={() => setPref(activeId!, { wallpaper: w || null })}
                        style={{ width: 36, height: 36, borderRadius: 8, border: (activeConv.wallpaper || '') === w ? '2px solid var(--brand)' : '1px solid var(--border)', background: w || '#fff', cursor: 'pointer' }} />
                    ))}
                  </div>
                  <div style={{ fontWeight: 600, margin: '12px 0 8px' }}>Disappearing messages</div>
                  <select className="input" style={{ width: '100%', fontSize: 13, marginBottom: 4 }}
                    value={String(activeConv.disappearingSeconds ?? activeConv.disappearing_seconds ?? 0)}
                    onChange={(e) => setPref(activeId!, { disappearingSeconds: e.target.value ? Number(e.target.value) : null })}>
                    <option value="0">Off</option>
                    <option value="86400">After 24 hours</option>
                    <option value="604800">After 7 days</option>
                  </select>
                  <div className="muted" style={{ fontSize: 10, marginBottom: 8 }}>
                    Applies to new messages for you. Screenshots and copies are not affected.
                  </div>
                  <div style={{ fontWeight: 600, margin: '12px 0 8px' }}>Support tools</div>
                  <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={saveLabel}>
                    <Icon name="tag" size={12} className="inline-ic" /> Label: {convLabel || 'none'}
                  </button>
                  <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={saveAssignment}>
                    <Icon name="user" size={12} className="inline-ic" /> Assigned: {assignment?.display_name || assignment?.username || 'unassigned'}
                  </button>
                  <div style={{ fontWeight: 600, margin: '12px 0 8px' }}>Chat lock</div>
                  <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }} onClick={toggleChatLock}>
                    {localStorage.getItem(`nexbd_chatlock_${activeId}`) ? 'Remove chat lock' : 'Lock chat on this device'}
                  </button>
                  <div className="muted" style={{ fontSize: 10, marginBottom: 8 }}>Client-side PIN stored hashed on this device only — not server-enforced.</div>
                  <div style={{ fontWeight: 600, margin: '12px 0 8px' }}>Danger zone</div>
                  <button className="btn btn-ghost" style={{ fontSize: 12, color: '#dc2626', display: 'block', marginBottom: 4 }} onClick={() => convAction('clear')}><Icon name="trash" size={13} className="inline-ic" /> Clear chat</button>
                  <button className="btn btn-ghost" style={{ fontSize: 12, display: 'block', marginBottom: 4 }} onClick={() => convAction('export')}><Icon name="download" size={13} className="inline-ic" /> Export chat (JSON)</button>
                  {activeConv.type === 'DIRECT' && otherMember && (
                    <>
                      <button className="btn btn-ghost" style={{ fontSize: 12 }}
                        onClick={async () => {
                          const reason = prompt('Report reason (spam, abuse, fake, other):') ?? 'other';
                          try {
                            await apiFetch(`/friends/report/${otherMember.user_id}`, {
                              method: 'POST', body: JSON.stringify({ reason, details: '' }),
                            });
                            setError('Report submitted');
                          } catch (e) { setError(e instanceof Error ? e.message : 'Report failed'); }
                        }}><Icon name="flag" size={13} className="inline-ic" /> Report</button>
                      <button className="btn btn-ghost" style={{ fontSize: 12, color: '#dc2626' }}
                        onClick={async () => {
                          try {
                            await apiFetch(`/friends/block`, { method: 'POST', body: JSON.stringify({ userId: otherMember.user_id }) });
                            setError('User blocked');
                          } catch (e) { setError(e instanceof Error ? e.message : 'Block failed'); }
                        }}><Icon name="ban" size={13} className="inline-ic" /> Block user</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

      {/* forward modal */}
      {forwardMsg && (
        <div style={modalOverlay} onClick={() => setForwardMsg(null)}>
          <div className="card" style={{ width: 340, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Forward message</h3>
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {conversations.filter((c) => c.id !== activeId).map((c) => (
                <div key={c.id} style={{ padding: '8px', borderRadius: 8, cursor: 'pointer' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--brand-light)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  onClick={async () => {
                    try {
                      await apiFetch(`/chat/messages/${forwardMsg.id}/forward/${c.id}`, { method: 'POST' });
                      setForwardMsg(null); setError('');
                    } catch (e2) { setError(e2 instanceof Error ? e2.message : 'Forward failed'); }
                  }}>
                  <strong style={{ fontSize: 13 }}>{convName(c)}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{c.last_msg_preview}</div>
                </div>
              ))}
              {conversations.length <= 1 && <div className="muted">No other conversations</div>}
            </div>
            <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setForwardMsg(null)}>Cancel</button>
          </div>
        </div>
      )}

      {/* set quick-reaction emoji for this conversation */}
      {quickEmojiOpen && (
        <div className="chat-dialog" style={modalOverlay} onClick={() => setQuickEmojiOpen(false)}>
          <div className="card" style={{ width: 340, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Quick reaction emoji</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Used by the composer button when the input is empty.</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4, maxHeight: 280, overflowY: 'auto' }}>
              {(emojiLib?.EMOJIS ?? []).map((e) => (
                <button key={e} title={e} aria-label={`Use ${e} as quick reaction`}
                  style={{ border: 'none', background: (activeConv?.quickEmoji || '❤️') === e ? 'var(--brand-light)' : 'none', fontSize: 20, cursor: 'pointer', padding: 4, borderRadius: 8 }}
                  onClick={() => saveQuickEmoji(e)}>{e}</button>
              ))}
            </div>
            <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setQuickEmojiOpen(false)}>Close</button>
          </div>
        </div>
      )}

      {/* messenger note editor (max 60 chars, expires in 24h) */}
      {noteDialog && (
        <div className="chat-dialog" style={modalOverlay} onClick={() => setNoteDialog(false)}>
          <div className="card" style={{ width: 340, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Your note</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
              Visible to your friends for 24 hours. Max 60 characters.
            </div>
            <input className="input" style={{ width: '100%', marginBottom: 10 }} placeholder="What's on your mind?"
              value={noteText} maxLength={60} autoFocus
              onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveMyNote(); }} />
            <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 10, textAlign: 'right' }}>{noteText.length}/60</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ fontSize: 13 }} onClick={saveMyNote}>Save note</button>
              {myNote && <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={async () => { await apiFetch('/chat/notes/me', { method: 'DELETE' }); setNoteDialog(false); loadNotes(); }}>Clear</button>}
              <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => setNoteDialog(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* edit nickname */}
      {nicknameOpen && (
        <div className="chat-dialog" style={modalOverlay} onClick={() => setNicknameOpen(false)}>
          <div className="card" style={{ width: 340, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Edit nickname</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Only you see this name in this chat.</div>
            <input className="input" style={{ width: '100%', marginBottom: 10 }} placeholder="Nickname"
              value={nicknameVal} maxLength={100} autoFocus
              onChange={(e) => setNicknameVal(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveNickname(); }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ fontSize: 13 }} onClick={saveNickname}>Save</button>
              {nicknameVal && <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => { setNicknameVal(''); }}>Clear</button>}
              <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => setNicknameOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* report */}
      {reportOpen && reportTarget && (
        <div className="chat-dialog" style={modalOverlay} onClick={() => setReportOpen(false)}>
          <div className="card" style={{ width: 360, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Report {reportTarget.name}</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Reporting does not block this user.</div>
            <select className="input" style={{ width: '100%', marginBottom: 8 }} value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}>
              <option value="">Select a reason…</option>
              <option value="SPAM">Spam</option>
              <option value="HARASSMENT">Harassment</option>
              <option value="HATE_SPEECH">Hate speech</option>
              <option value="SCAM">Scam / fraud</option>
              <option value="INAPPROPRIATE">Inappropriate content</option>
              <option value="OTHER">Other</option>
            </select>
            <textarea className="input" style={{ width: '100%', minHeight: 70 }} placeholder="Details (optional)"
              value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn" style={{ fontSize: 13 }} disabled={!reportReason} onClick={submitReport}>Submit report</button>
              <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => setReportOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* profile modal */}
      {profileUser && (
        <div style={modalOverlay} onClick={() => setProfileUser(null)}>
          <div className="card" style={{ width: 380, padding: 20 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
              <Avatar name={profileUser.display_name} avatar={profileUser.avatar_url} online={profileUser.is_online === 1} size={56} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{profileUser.display_name || profileUser.username}</div>
                <div className="muted" style={{ fontSize: 12 }}>@{profileUser.username}</div>
                {profileUser.is_verified === 1 && <span className="badge"><Icon name="badge" size={11} className="inline-ic" /> Verified</span>}
              </div>
            </div>
            {profileUser.custom_status && <div style={{ fontSize: 13, marginBottom: 8 }}><Icon name="msg" size={13} className="inline-ic" /> {profileUser.custom_status}</div>}
            {profileUser.bio && <div style={{ fontSize: 13, marginBottom: 8 }}>{profileUser.bio}</div>}
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              {profileUser.is_online === 1 ? 'Active now' : profileUser.last_seen_at ? `Last seen ${timeAgo(profileUser.last_seen_at)}` : ''}
              {profileUser.friends_count != null && <div>Friends: {profileUser.friends_count} · Followers: {profileUser.followers_count} · Following: {profileUser.following_count}</div>}
              {profileUser.profession && <div><Icon name="briefcase" size={13} className="inline-ic" /> {profileUser.profession}</div>}
              {profileUser.city && <div><Icon name="pinmap" size={13} className="inline-ic" /> {profileUser.city}{profileUser.country ? `, ${profileUser.country}` : ''}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1 }} onClick={async () => {
                const res = await apiFetch<{ id: number }>('/chat/conversations', {
                  method: 'POST', body: JSON.stringify({ type: 'DIRECT', userId: profileUser.id }),
                });
                setProfileUser(null);
                await loadConversations();
                openConversation({ id: res.id, type: 'DIRECT', title: null, last_msg_preview: null, last_msg_at: null, unread_count: 0 });
              }}>Message</button>
              <button className="btn btn-ghost" onClick={() => { setProfileUser(null); }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* call overlay */}
      {activeCall && callStatus !== 'idle' && (
        <div className="call-overlay">
          <div className="call-card">
            <div className={`call-avatar ${callStatus === 'outgoing' || callStatus === 'incoming' ? 'pulse' : ''}`}>
              {activeCall.isGroup
                ? <Icon name="users" size={30} />
                : <Avatar name={convName(activeConv || ({ id: activeCall.conversationId } as Conversation))}
                    avatar={otherMember?.avatar_url} size={72} />}
            </div>
            <div className="call-name">
              {activeCall.isGroup ? 'Group call' : convName(activeConv || ({ id: activeCall.conversationId } as Conversation))}
            </div>
            <div className="call-status">
              {callStatus === 'outgoing' && `Calling… ${activeCall.callType === 'VIDEO' ? 'video' : 'voice'}`}
              {callStatus === 'incoming' && `Incoming ${activeCall.callType === 'VIDEO' ? 'video' : 'voice'} call`}
              {callStatus === 'active' && callPhase === 'connected' && 'Connected'}
              {callStatus === 'active' && callPhase === 'connecting' && 'Connecting media…'}
              {callStatus === 'active' && callPhase === 'failed' && 'Media failed — check network/permissions'}
            </div>
            {(remoteStream || localStream) && (
              <div style={{ position: 'relative', width: '100%', maxWidth: 360, margin: '0 auto 10px', background: '#000', borderRadius: 12, overflow: 'hidden', aspectRatio: '4/3' }}>
                {remoteStream
                  ? <video ref={remoteVideoRef} autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 13 }}>Waiting for remote media…</div>}
                {localStream && activeCall.callType === 'VIDEO' && (
                  <video ref={localVideoRef} autoPlay playsInline muted style={{ position: 'absolute', bottom: 8, right: 8, width: 84, height: 63, objectFit: 'cover', borderRadius: 8, border: '2px solid rgba(255,255,255,.6)' }} />
                )}
              </div>
            )}
            <div className="call-actions" style={{ gap: 14 }}>
              {callStatus === 'incoming' && (
                <>
                  <button className="call-btn decline" aria-label="Decline call" title="Decline" onClick={rejectCall}>
                    <Icon name="close" size={22} />
                  </button>
                  <button className="call-btn accept" aria-label="Answer call" title="Answer" onClick={answerCall}>
                    <Icon name="phone" size={22} />
                  </button>
                </>
              )}
              {(callStatus === 'outgoing' || callStatus === 'active') && (
                <>
                  {callStatus === 'active' && (
                    <>
                      <button className="call-btn" aria-label={micOn ? 'Mute mic' : 'Unmute mic'} title={micOn ? 'Mute' : 'Unmute'} onClick={toggleMic}
                        style={{ background: micOn ? 'rgba(255,255,255,.15)' : '#FF3B30' }}>
                        <Icon name={micOn ? 'mic' : 'micoff'} size={20} />
                      </button>
                      {activeCall.callType === 'VIDEO' && (
                        <button className="call-btn" aria-label={camOn ? 'Camera off' : 'Camera on'} title={camOn ? 'Cam off' : 'Cam on'} onClick={toggleCam}
                          style={{ background: camOn ? 'rgba(255,255,255,.15)' : '#FF3B30' }}>
                          <Icon name="video" size={20} />
                        </button>
                      )}
                    </>
                  )}
                  <button className="call-btn decline" aria-label="End call" title="End call" onClick={endCall}>
                    <Icon name="phoneoff" size={22} />
                  </button>
                </>
              )}
            </div>
            {callStatus === 'active' && callPhase === 'connecting' && (
              <div className="call-note">Negotiating media…</div>
            )}
            {callStatus === 'active' && callPhase === 'failed' && (
              <div className="call-note">Media connection failed — check camera/mic permissions and network.</div>
            )}
          </div>
        </div>
      )}

      {/* chat lock prompt (client-side PIN, this device) */}
      {pendingConv && (
        <div style={modalOverlay}>
          <div className="card" style={{ width: 300, padding: 20, textAlign: 'center' }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}><Icon name="lock" size={30} /></div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>{convName(pendingConv)}</div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>Enter PIN to open this chat</div>
            <input className="input" type="password" inputMode="numeric" style={{ textAlign: 'center', marginBottom: 8 }}
              value={lockInput} onChange={(e) => setLockInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitLock()} autoFocus />
            {lockError && <div className="error-text" style={{ fontSize: 12, marginBottom: 6 }}>{lockError}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1 }} onClick={submitLock}>Unlock</button>
              <button className="btn btn-ghost" onClick={() => setPendingConv(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const iconBtn: React.CSSProperties = {
  border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16,
  padding: '4px 6px', borderRadius: 4,
};
const menuItem: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', border: 'none', background: 'none',
  padding: '7px 10px', fontSize: 13, cursor: 'pointer', borderRadius: 6,
};
const modalOverlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
};
