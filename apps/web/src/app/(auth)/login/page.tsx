'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setTokens } from '@/lib/api';
import { Icon } from '@/components/icons';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [twoFactor, setTwoFactor] = useState<{ token: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  function validate() {
    const e: typeof errors = {};
    if (!identifier.trim()) e.identifier = 'Enter your phone, email or username';
    if (!password) e.password = 'Enter your password';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await apiFetch<
        | { accessToken: string; refreshToken: string }
        | { requiresTwoFactor: true; twoFactorToken: string }
      >('/auth/login', { method: 'POST', body: JSON.stringify({ identifier: identifier.trim(), password }) }, false);
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        setTwoFactor({ token: res.twoFactorToken });
        return;
      }
      const ok = res as { accessToken: string; refreshToken: string };
      setTokens(ok.accessToken, ok.refreshToken);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function onTwoFactor(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (totpCode.length !== 6) { setError('Enter the 6-digit code'); return; }
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; refreshToken: string }>(
        '/auth/2fa/login',
        { method: 'POST', body: JSON.stringify({ twoFactorToken: twoFactor?.token, otp: totpCode }) },
        false,
      );
      setTokens(res.accessToken, res.refreshToken);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo"><img className="mark-img" src="/nexbd-logo.png" alt="NexBD" />NexBD</div>
        <h1>{twoFactor ? 'Two-factor verification' : 'Welcome back'}</h1>
        <div className="brand-sub">{twoFactor ? 'Enter the code from your authenticator app' : 'বাংলাদেশের Super App — Login / লগইন'}</div>
        {twoFactor ? (
          <form onSubmit={onTwoFactor}>
            <label className="field-label" htmlFor="totp">Authentication code</label>
            <input
              id="totp"
              className="input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              required
            />
            {error && <div className="error-text" role="alert">{error}</div>}
            <button className="btn" disabled={loading || totpCode.length !== 6}>
              {loading ? 'Verifying…' : 'Verify'}
            </button>
            <button type="button" className="btn ghost" style={{ marginTop: 8, width: '100%' }} onClick={() => { setTwoFactor(null); setTotpCode(''); setError(''); }}>
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={onSubmit} noValidate={false}>
            <div>
              <label className="field-label" htmlFor="identifier">Phone, email or username</label>
              <input
                id="identifier"
                className="input"
                autoComplete="username"
                placeholder="e.g. 01XXXXXXXXX or username"
                value={identifier}
                onChange={(e) => { setIdentifier(e.target.value); setErrors((p) => ({ ...p, identifier: undefined })); }}
                aria-invalid={!!errors.identifier}
                required
              />
              {errors.identifier && <div className="field-err">{errors.identifier}</div>}
            </div>
            <div>
              <label className="field-label" htmlFor="password">Password</label>
              <div className="pw-wrap">
                <input
                  id="password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrors((p) => ({ ...p, password: undefined })); }}
                  aria-invalid={!!errors.password}
                  required
                />
                <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} tabIndex={-1}>
                  <Icon name={showPw ? 'eye' : 'lock'} size={16} />
                </button>
              </div>
              {errors.password && <div className="field-err">{errors.password}</div>}
            </div>
            {error && <div className="error-text auth-alert" role="alert">{error}</div>}
            <button className="btn" disabled={loading} aria-busy={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        )}
        {!twoFactor && (
          <div className="row" style={{ marginTop: 16 }}>
            <Link href="/forgot-password">Forgot password?</Link>
          </div>
        )}
        {!twoFactor && (
          <div className="row" style={{ marginTop: 8 }}>
            <span className="muted">New here?</span>
            <Link href="/register">Create account</Link>
          </div>
        )}
      </div>
    </div>
  );
}
