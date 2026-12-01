const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

// Fail loudly in production builds if the API URL was never configured —
// silently falling back to localhost breaks every deployed request.
// Localhost API URLs are still allowed when the app itself is served from
// localhost (local `next start` testing); they throw on any real domain.
const isLocalOrigin =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const apiPointsToLocal = API_URL.includes('localhost') || API_URL.includes('127.0.0.1');
if (
  typeof window !== 'undefined' &&
  process.env.NODE_ENV === 'production' &&
  (!process.env.NEXT_PUBLIC_API_URL || (apiPointsToLocal && !isLocalOrigin))
) {
  throw new Error(
    'NEXT_PUBLIC_API_URL is not configured for production. ' +
      'Set it to the public API base URL (e.g. https://<host>/api) and rebuild.',
  );
}

export interface ApiError {
  code: string;
  message: string | string[];
}

export class ApiRequestError extends Error {
  constructor(public status: number, public error: ApiError) {
    super(typeof error.message === 'string' ? error.message : error.message.join(', '));
  }
}

export class ApiTimeoutError extends Error {
  constructor(public timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms`);
    this.name = 'ApiTimeoutError';
  }
}

export class ApiNetworkError extends Error {
  constructor(public cause?: unknown) {
    super('Network error — check your connection and try again');
    this.name = 'ApiNetworkError';
  }
}

export interface ApiFetchOptions {
  /** Abort the request after this many ms (default: none). */
  timeoutMs?: number;
  /** External AbortSignal (e.g. component unmount / React Query). */
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 30_000;

// Lazy import to avoid a circular dep — error-report has no api imports.
let reportApiFailure: (path: string, method: string, kind: string, detail?: unknown) => void = () => {};
if (typeof window !== 'undefined') {
  // Dynamic require avoided; wire via a microtask-safe dynamic import.
  void import('./error-report').then((m) => {
    reportApiFailure = (path, method, kind, detail) =>
      m.reportClientError({
        kind: `api:${kind}`,
        message: `${method} ${path} — ${kind}`,
        apiPath: path,
        extra: { method, detail: detail instanceof Error ? detail.message : detail },
      });
  });
}

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onAuthFailure: (() => void) | null = null;

// ---- GET dedup + micro-cache ----
// Rapid remounts/navigation fire identical GETs (e.g. /users/me on every page).
// Dedup in-flight requests and cache GET responses for a few seconds. Any
// mutation or logout clears the cache so user-specific data never goes stale
// or leaks across accounts.
const GET_CACHE_TTL_MS = 5000;
const getCache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

function clearApiCache() {
  getCache.clear();
  inflight.clear();
}

export function setTokens(access: string | null, refresh: string | null) {
  // Token change (login/logout/account switch) invalidates all cached GETs —
  // prevents one user's data leaking to another on shared devices.
  if (access !== accessToken) clearApiCache();
  accessToken = access;
  refreshToken = refresh;
  if (typeof window !== 'undefined') {
    if (access) localStorage.setItem('nexbd_access', access);
    else localStorage.removeItem('nexbd_access');
    if (refresh) localStorage.setItem('nexbd_refresh', refresh);
    else localStorage.removeItem('nexbd_refresh');
  }
}

export function getRefreshToken() {
  if (refreshToken) return refreshToken;
  if (typeof window !== 'undefined') return localStorage.getItem('nexbd_refresh');
  return null;
}

export function initAuthFromStorage() {
  if (typeof window === 'undefined') return;
  accessToken = localStorage.getItem('nexbd_access');
  refreshToken = localStorage.getItem('nexbd_refresh');
}

export function setAuthFailureHandler(fn: () => void) {
  onAuthFailure = fn;
}

async function tryRefresh(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return false;
    const json = await res.json();
    const data = json.data ?? json;
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true,
  apiOpts: ApiFetchOptions = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isGet = method === 'GET' && !options.body;
  const cacheKey = `${method} ${path}`;

  if (isGet) {
    const hit = getCache.get(cacheKey);
    if (hit && Date.now() - hit.at < GET_CACHE_TTL_MS) return hit.data as T;
    const pending = inflight.get(cacheKey);
    if (pending) return pending as Promise<T>;
  } else {
    // Mutations invalidate cached GETs — keeps data correct after writes.
    getCache.clear();
  }

  const timeoutMs = apiOpts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const doFetch = async (): Promise<T> => {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

    // Combine external signal + timeout into one AbortController.
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
    const onExternalAbort = () => ctrl.abort();
    if (apiOpts.signal) {
      if (apiOpts.signal.aborted) ctrl.abort();
      else apiOpts.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, { ...options, headers, signal: ctrl.signal });
    } catch (e) {
      if (timedOut) {
        reportApiFailure(path, method, 'timeout', timeoutMs);
        throw new ApiTimeoutError(timeoutMs);
      }
      if (apiOpts.signal?.aborted || ctrl.signal.aborted) throw e;
      reportApiFailure(path, method, 'network', e);
      throw new ApiNetworkError(e);
    } finally {
      clearTimeout(timer);
      apiOpts.signal?.removeEventListener('abort', onExternalAbort);
    }

    if (res.status === 401 && retry && (await tryRefresh())) {
      return apiFetch<T>(path, options, false, apiOpts);
    }
    if (res.status === 401 && !retry) {
      setTokens(null, null);
      onAuthFailure?.();
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const err = json?.error ?? { code: 'UNKNOWN', message: res.statusText };
      throw new ApiRequestError(res.status, err);
    }
    return (json?.data ?? json) as T;
  };

  if (!isGet) return doFetch();

  const p = doFetch()
    .then((data) => {
      getCache.set(cacheKey, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(cacheKey));
  inflight.set(cacheKey, p);
  return p;
}
