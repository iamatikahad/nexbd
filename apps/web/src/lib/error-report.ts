'use client';

// Client error reporter → POST /api/client-errors (sanitized, no secrets).
// Install once on app mount; also callable from React error boundaries.

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const ENDPOINT = `${API_URL}/client-errors`;

const SENSITIVE_KEYS = /pass|token|secret|auth|cookie|otp|pin|cvv|card/i;

function sanitizeValue(v: unknown, depth = 0): unknown {
  if (depth > 3 || v == null) return v;
  if (typeof v === 'string') return v.slice(0, 2000);
  if (typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => sanitizeValue(x, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEYS.test(k) ? '[redacted]' : sanitizeValue(val, depth + 1);
  }
  return out;
}

function requestId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function reportClientError(payload: {
  kind?: string;
  message?: string;
  stack?: string;
  componentStack?: string;
  url?: string;
  apiPath?: string;
  status?: number;
  extra?: unknown;
}) {
  if (typeof window === 'undefined') return;
  const body = JSON.stringify(
    sanitizeValue({
      kind: payload.kind ?? 'error',
      message: payload.message ?? 'unknown',
      stack: payload.stack,
      componentStack: payload.componentStack,
      url: payload.url ?? window.location.href,
      apiPath: payload.apiPath,
      status: payload.status,
      requestId: requestId(),
      extra: payload.extra,
    }),
  );
  try {
    // sendBeacon survives page unload; fetch keepalive is the fallback.
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(ENDPOINT, blob)) return;
    }
    void fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* reporting must never throw */
  }
}

let installed = false;

/** Idempotent — safe to call from multiple components. */
export function installErrorReporting() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (e) => {
    reportClientError({
      kind: 'error',
      message: e.message,
      stack: e.error instanceof Error ? e.error.stack : undefined,
      url: window.location.href,
    });
  });

  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    reportClientError({
      kind: 'unhandledrejection',
      message: r instanceof Error ? r.message : String(r),
      stack: r instanceof Error ? r.stack : undefined,
      url: window.location.href,
    });
  });
}
