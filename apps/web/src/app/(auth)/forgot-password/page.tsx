'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'phone' | 'reset'>('phone');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setNotice(''); setLoading(true);
    try {
      const res = await apiFetch<{ sent: boolean; devOtp?: string }>('/auth/forgot-password', {
        method: 'POST', body: JSON.stringify({ phone }),
      }, false);
      setNotice(res.devOtp ? `OTP sent (dev mode): ${res.devOtp}` : 'If an account exists, an OTP was sent.');
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally { setLoading(false); }
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setNotice('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST', body: JSON.stringify({ phone, otp, newPassword: password }),
      }, false);
      setNotice('Password reset. All sessions were signed out — you can now log in.');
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
        {step === 'phone' ? (
          <form onSubmit={sendOtp}>
            <input className="input" placeholder="Registered phone (01XXXXXXXXX)" value={phone}
              onChange={(e) => setPhone(e.target.value)} required />
            {error && <div className="error-text">{error}</div>}
            <button className="btn" disabled={loading}>{loading ? 'Sending…' : 'Send OTP'}</button>
          </form>
        ) : (
          <form onSubmit={reset}>
            <input className="input" placeholder="OTP code" value={otp}
              onChange={(e) => setOtp(e.target.value)} required inputMode="numeric" />
            <input className="input" type="password" placeholder="New password (min 8 chars)" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
            <input className="input" type="password" placeholder="Confirm new password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} required />
            {error && <div className="error-text">{error}</div>}
            {notice && <div className="muted" style={{ fontSize: 13 }}>{notice}</div>}
            <button className="btn" disabled={loading || !otp || password.length < 8 || !confirm}>{loading ? 'Resetting…' : 'Reset password'}</button>
          </form>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          <Link href="/login">Back to login</Link>
        </div>
      </div>
    </div>
  );
}
