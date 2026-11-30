'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { Icon } from '@/components/icons';

const PHONE_RE = /^01[3-9]\d{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function strength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: '' };
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^a-zA-Z0-9]/.test(pw)) s++;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'];
  return { score: Math.min(s, 4), label: labels[Math.min(s, 4)] };
}

export default function RegisterPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const pwScore = useMemo(() => strength(password), [password]);

  function setErr(k: string, v?: string) { setErrors((p) => { const n = { ...p }; if (v) n[k] = v; else delete n[k]; return n; }); }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (mode === 'phone') {
      const p = phone.replace(/[\s-]/g, '');
      if (!p) e.phone = 'Phone number is required';
      else if (!PHONE_RE.test(p)) e.phone = 'Enter a valid BD number (01XXXXXXXXX)';
    } else {
      if (!email.trim()) e.email = 'Email is required';
      else if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address';
    }
    if (mode === 'email' && !password) e.password = 'Password is required';
    else if (password && password.length < 8) e.password = 'Password must be at least 8 characters';
    if (confirm && confirm !== password) e.confirm = 'Passwords do not match';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      if (mode === 'phone') {
        const res = await apiFetch<{ phone: string; devOtp?: string }>(
          '/auth/register/phone',
          {
            method: 'POST',
            body: JSON.stringify({ phone: phone.replace(/[\s-]/g, ''), password: password || undefined, displayName: displayName.trim() || undefined }),
          },
          false,
        );
        sessionStorage.setItem('nexbd_pending_phone', res.phone);
        if (res.devOtp) sessionStorage.setItem('nexbd_dev_otp', res.devOtp);
        router.push('/verify');
      } else {
        await apiFetch('/auth/register/email', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password, displayName: displayName.trim() || undefined }),
        });
        router.push('/login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo"><img className="mark-img" src="/nexbd-logo.png" alt="NexBD" />NexBD</div>
        <h1>Create account</h1>
        <div className="brand-sub">নতুন অ্যাকাউন্ট তৈরি করুন</div>
        <div className="seg" role="tablist" aria-label="Registration method">
          <button type="button" role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'on' : ''} onClick={() => { setMode('phone'); setErrors({}); setError(''); }}>Phone</button>
          <button type="button" role="tab" aria-selected={mode === 'email'} className={mode === 'email' ? 'on' : ''} onClick={() => { setMode('email'); setErrors({}); setError(''); }}>Email</button>
        </div>
        <form onSubmit={onSubmit}>
          {mode === 'phone' ? (
            <div>
              <label className="field-label" htmlFor="phone">Phone number</label>
              <input
                id="phone"
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setErr('phone'); }}
                aria-invalid={!!errors.phone}
                required
              />
              {errors.phone && <div className="field-err">{errors.phone}</div>}
            </div>
          ) : (
            <div>
              <label className="field-label" htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErr('email'); }}
                aria-invalid={!!errors.email}
                required
              />
              {errors.email && <div className="field-err">{errors.email}</div>}
            </div>
          )}
          <div>
            <label className="field-label" htmlFor="displayName">Display name <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label>
            <input
              id="displayName"
              className="input"
              autoComplete="nickname"
              placeholder="How others see you"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="password">Password{mode === 'phone' && <span className="muted" style={{ fontWeight: 400 }}> (optional — set later)</span>}</label>
            <div className="pw-wrap">
              <input
                id="password"
                className="input"
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min. 8 characters"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setErr('password'); }}
                aria-invalid={!!errors.password}
                required={mode === 'email'}
                minLength={8}
              />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} tabIndex={-1}>
                <Icon name={showPw ? 'eye' : 'lock'} size={16} />
              </button>
            </div>
            {password && (
              <div className="strength" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={i < pwScore.score ? `on s${pwScore.score}` : ''} />
                ))}
                <em>{pwScore.label}</em>
              </div>
            )}
            {errors.password && <div className="field-err">{errors.password}</div>}
          </div>
          {password && (
            <div>
              <label className="field-label" htmlFor="confirm">Confirm password</label>
              <input
                id="confirm"
                className="input"
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repeat password"
                value={confirm}
                onChange={(e) => { setConfirm(e.target.value); setErr('confirm'); }}
                aria-invalid={!!errors.confirm}
              />
              {errors.confirm && <div className="field-err">{errors.confirm}</div>}
            </div>
          )}
          {error && <div className="error-text auth-alert" role="alert">{error}</div>}
          <button className="btn" disabled={loading} aria-busy={loading}>
            {loading ? 'Creating account…' : mode === 'phone' ? 'Send OTP & register' : 'Create account'}
          </button>
        </form>
        <div className="row" style={{ marginTop: 16 }}>
          <span className="muted">Have an account?</span>
          <Link href="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
