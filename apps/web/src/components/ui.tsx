'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRequestError, apiFetch } from '@/lib/api';
import { SpecialDayBanner } from '@/components/SpecialDayBanner';
import type { CSSProperties, ReactNode } from 'react';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

// ---- Signed media URLs ----
// Media content requires either a JWT or a short-lived HMAC-signed URL issued
// by GET /media/:id/sign. <img> tags cannot send Authorization headers, so we
// fetch a signed URL per media id and cache it (re-fetching near expiry).

const signCache = new Map<number, { url: string; refreshAt: number }>();
const SIGN_TTL_MS = 10 * 60 * 1000; // refresh 5 min before the 15-min server TTL

function mediaIdFrom(src: number | string | null | undefined): number | null {
  if (src === null || src === undefined || src === '') return null;
  const m = String(src).match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

async function getSignedUrl(mediaId: number): Promise<string | null> {
  const hit = signCache.get(mediaId);
  if (hit && hit.refreshAt > Date.now()) return hit.url;
  try {
    const res = await apiFetch<{ url: string; expiresAt: string }>(`/media/${mediaId}/sign`);
    const abs = res.url.startsWith('http') ? res.url : `${API_ORIGIN}${res.url}`;
    signCache.set(mediaId, { url: abs, refreshAt: Date.now() + SIGN_TTL_MS });
    return abs;
  } catch {
    return null;
  }
}

export async function getSignedMediaUrl(media: number | string | null | undefined): Promise<string | null> {
  const id = mediaIdFrom(media);
  if (!id) return null;
  return getSignedUrl(id);
}

export function SignedImage({ media, alt = '', style, className }: {
  media: number | string | null | undefined;
  alt?: string;
  style?: CSSProperties;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const id = mediaIdFrom(media);
    if (!id) { setSrc(null); return; }
    let alive = true;
    getSignedUrl(id).then((u) => { if (alive) setSrc(u); });
    return () => { alive = false; };
  }, [media]);
  if (!src) return null;
  return <img src={src} alt={alt} style={style} className={className} loading="lazy" decoding="async" />;
}

export function SignedAudio({ media, style }: {
  media: number | string | null | undefined;
  style?: CSSProperties;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const id = mediaIdFrom(media);
    if (!id) { setSrc(null); return; }
    let alive = true;
    getSignedUrl(id).then((u) => { if (alive) setSrc(u); });
    return () => { alive = false; };
  }, [media]);
  if (!src) return <div className="muted" style={{ fontSize: 12 }}>Loading audio…</div>;
  return <audio controls src={src} style={style} />;
}

export function SignedVideo({ media, style }: {
  media: number | string | null | undefined;
  style?: CSSProperties;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const id = mediaIdFrom(media);
    if (!id) { setSrc(null); return; }
    let alive = true;
    getSignedUrl(id).then((u) => { if (alive) setSrc(u); });
    return () => { alive = false; };
  }, [media]);
  if (!src) return <div className="muted" style={{ fontSize: 12 }}>Loading video…</div>;
  return <video controls src={src} style={style} />;
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div style={{ padding: '28px 0', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
      <div className="skeleton" style={{ width: 28, height: 28, borderRadius: '50%' }} />
      <span className="muted small">{label}</span>
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiRequestError ? error.message : error instanceof Error ? error.message : 'Something went wrong';
  return <div className="error-text" role="alert">{msg}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <EmptyState>{children}</EmptyState>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 600 }}>
      {label}
      {children}
      {hint ? <span className="muted" style={{ fontWeight: 400 }}>{hint}</span> : null}
    </label>
  );
}

export function Badge({ children, tone = 'ok' }: { children: ReactNode; tone?: 'ok' | 'warn' | 'muted' | 'danger' }) {
  const cls = tone === 'ok' ? '' : tone === 'warn' ? 'warn' : tone === 'danger' ? 'warn' : 'muted';
  return <span className={`badge ${cls}`.trim()}>{children}</span>;
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="card" style={{ padding: '16px 18px' }}>
      <div className="muted" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{value}</div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (t: T) => void;
}) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.id} className={`tab ${active === t.id ? 'active' : ''}`} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function fmtBdt(n: number | null | undefined) {
  if (n === null || n === undefined) return '—';
  return `৳${Number(n).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return d.toLocaleDateString('en-GB');
}

export function statusTone(status?: string | null): 'ok' | 'warn' | 'muted' | 'danger' {
  const s = (status ?? '').toUpperCase();
  if (['ACTIVE', 'APPROVED', 'PAID', 'DELIVERED', 'COMPLETED', 'PUBLISHED', 'ACCEPTED', 'ONLINE'].includes(s)) return 'ok';
  if (['PENDING', 'PENDING_REVIEW', 'DRAFT', 'PLACED', 'REQUESTED', 'PROCESSING', 'SCHEDULED'].includes(s)) return 'warn';
  if (['REJECTED', 'CANCELLED', 'FAILED', 'DECLINED', 'BANNED', 'SUSPENDED'].includes(s)) return 'danger';
  return 'muted';
}

/* ================= Design-system primitives ================= */

// ---- Avatar ----

export function Avatar({ name, src, size = 'md', online, ring, className = '' }: {
  name?: string | null;
  src?: string | number | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  ring?: boolean;
  className?: string;
}) {
  const [imgOk, setImgOk] = useState(true);
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const mediaSrc = typeof src === 'number' ? `/api/media/${src}/content` : src;
  const isMedia = typeof src === 'number' || (typeof src === 'string' && /media|\/\d+/.test(src));
  const plainSrc = typeof mediaSrc === 'string' && mediaSrc.startsWith('http') ? mediaSrc : null;
  const showImg = mediaSrc && imgOk && !isMedia;
  const hasImage = !!(mediaSrc && imgOk);
  return (
    <span className={`avatar ${size} ${online ? 'online' : ''} ${ring ? 'ring' : ''} ${className}`.trim()}>
      {!hasImage && initial}
      {isMedia
        ? <SignedImage media={mediaSrc} alt={name || ''} />
        : (showImg || (plainSrc && imgOk))
          ? <img src={plainSrc || String(mediaSrc)} alt={name || ''} onError={() => setImgOk(false)} />
          : null}
    </span>
  );
}

// ---- Skeleton ----

export function Skeleton({ w, h, className = '', style }: { w?: number | string; h?: number | string; className?: string; style?: CSSProperties }) {
  return <div className={`skeleton ${className}`} style={{ width: w, height: h, ...style }} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card">
      <div className="row" style={{ gap: 12 }}>
        <Skeleton w={44} h={44} style={{ borderRadius: '50%' }} />
        <div className="grow">
          <Skeleton w="40%" h={13} />
          <Skeleton w="25%" h={11} />
        </div>
      </div>
      {Array.from({ length: lines }).map((_, i) => <Skeleton key={i} w={i === lines - 1 ? '60%' : '100%'} h={12} />)}
    </div>
  );
}

// ---- Empty state ----

export function EmptyState({ icon = '◇', title, children, action }: {
  icon?: string;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="ic">{icon}</div>
      {title ? <h4>{title}</h4> : null}
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

// ---- Page header ----

export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-header-wrap">
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          {sub ? <div className="sub">{sub}</div> : null}
        </div>
        {children ? <div className="row">{children}</div> : null}
      </div>
      <SpecialDayBanner />
    </div>
  );
}

// ---- Modal / Drawer / Sheet ----

export function Modal({ open, onClose, title, children, footer, wide, small }: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  small?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  const cls = `modal${wide ? ' wide' : ''}${small ? ' sm' : ''}`;
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cls} role="dialog" aria-modal="true">
        {title !== undefined || true ? (
          <div className="modal-head">
            <h3>{title}</h3>
            <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
          </div>
        ) : null}
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body" style={{ flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

export function BottomSheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="grab" />
        {title ? <div style={{ fontWeight: 700, marginBottom: 10 }}>{title}</div> : null}
        {children}
      </div>
    </div>
  );
}

// ---- Context menu ----

export function ContextMenu({ x, y, onClose, children }: {
  x: number; y: number; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return (
    <div ref={ref} className="context-menu" style={{ left: Math.min(x, window.innerWidth - 200), top: Math.min(y, window.innerHeight - 320) }}>
      {children}
    </div>
  );
}

// ---- Toasts ----

type ToastFn = (msg: string, tone?: 'ok' | 'err' | 'warn' | 'info') => void;
let toastFn: ToastFn = () => {};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: string }[]>([]);
  const idRef = useRef(0);

  const push = useCallback<ToastFn>((msg, tone = 'ok') => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => {
      setToasts((t) => t.map((x) => (x.id === id ? { ...x, tone: 'out' } : x)));
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 300);
    }, 3200);
  }, []);

  useEffect(() => { toastFn = push; return () => { toastFn = () => {}; }; }, [push]);

  return (
    <>
      {children}
      <div className="toast-root" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>{t.msg}</div>
        ))}
      </div>
    </>
  );
}

export function toast(msg: string, tone: 'ok' | 'err' | 'warn' | 'info' = 'ok') {
  toastFn(msg, tone);
}
