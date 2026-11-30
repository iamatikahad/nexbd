'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

const RESEND_SECS = 60;

export default function ForgotPasswordPage() {
  const [channel, setChannel] = useState<'PHONE' | 'EMAIL'>('EMAIL');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError(''); setNotice(''); setLoading(true);
    try {
      const endpoint = channel === 'EMAIL' ? '/auth/forgot-password/email' : '/auth/forgot-password';
      const body = channel === 'EMAIL' ? { email: identifier } : { phone: identifier };
      const res = await apiFetch<{ sent: boolean; devOtp?: string }>(endpoint, {
        method: 'POST', body: JSON.stringify(body),
      }, false);
      setNotice(res.devOtp ? `OTP sent (dev mode): ${res.devOtp}` : `If an account exists, a code was sent to your ${channel === 'EMAIL' ? 'email' : 'phone'}.`);
      setStep('reset');
      setCooldown(RESEND_SECS);
      setOtp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code');
    } finally { setLoading(false); }
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setNotice('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      const endpoint = channel === 'EMAIL' ? '/auth/reset-password/email' : '/auth/reset-password';
      const body = channel === 'EMAIL'
        ? { email: identifier, otp, newPassword: password }
        : { phone: identifier, otp, newPassword: password };
      await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) }, false);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally { setLoading(false); }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo"><img className="mark-img" src="/nexbd-logo.png" alt="NexBD" />NexBD</div>
        <h1>Reset password</h1>
        <div className="brand-sub">পাসওয়ার্ড রিসেট — OTP verification</div>

        {step === 'request' && (
          <>
            <div className="tabs" style={{ marginBottom: 14 }}>
              {(['EMAIL', 'PHONE'] as const).map((c) => (
                <button key={c} type="button" className={`tab${channel === c ? ' active' : ''}`}
                  onClick={() => { setChannel(c); setIdentifier(''); setError(''); }}>
                  {c === 'EMAIL' ? 'Email' : 'Phone'}
                </button>
              ))}
            </div>
            <form onSubmit={sendOtp}>
              <input className="input"
                type={channel === 'EMAIL' ? 'email' : 'tel'}
                placeholder={channel === 'EMAIL' ? 'Registered email' : 'Registered phone (01XXXXXXXXX)'}
                value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
              {error && <div className="error-text">{error}</div>}
              <button className="btn" disabled={loading || !identifier.trim()}>
                {loading ? 'Sending…' : 'Send OTP'}
              </button>
            </form>
          </>
        )}

        {step === 'reset' && (
          <form onSubmit={reset}>
            <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
              Code sent to <b>{identifier}</b> — valid for 5 minutes.
            </div>
            <input className="input" placeholder="6-digit OTP" value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required inputMode="numeric" autoComplete="one-time-code" />
            <input className="input" type="password" placeholder="New password (min 8 chars)" value={password}
              onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            <input className="input" type="password" placeholder="Confirm new password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} required />
            {error && <div className="error-text">{error}</div>}
            {notice && <div className="muted" style={{ fontSize: 13 }}>{notice}</div>}
            <button className="btn" disabled={loading || otp.length !== 6 || password.length < 8 || !confirm}>
              {loading ? 'Resetting…' : 'Reset password'}
            </button>
            <button type="button" className="btn ghost" style={{ marginTop: 8, width: '100%' }}
              disabled={cooldown > 0 || loading} onClick={() => sendOtp()}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>✓</div>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Password reset</div>
            <div className="muted" style={{ fontSize: 13 }}>All sessions were signed out. Log in with your new password.</div>
            <Link href="/login" className="btn" style={{ display: 'inline-block', marginTop: 14 }}>Go to login</Link>
          </div>
        )}

        <div className="row" style={{ marginTop: 16 }}>
          <Link href="/login">Back to login</Link>
        </div>
      </div>
    </div>
  );
}
