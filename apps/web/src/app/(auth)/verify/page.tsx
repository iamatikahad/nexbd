'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setTokens } from '@/lib/api';

export default function VerifyPage() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devOtp] = useState(() =>
    typeof window !== 'undefined' ? sessionStorage.getItem('nexbd_dev_otp') ?? '' : '',
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const finalPhone = phone || sessionStorage.getItem('nexbd_pending_phone') || '';
      const res = await apiFetch<{ accessToken: string; refreshToken: string }>(
        '/auth/verify-otp',
        { method: 'POST', body: JSON.stringify({ phone: finalPhone, otp }) },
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
        <h1>Verify OTP</h1>
        <div className="brand-sub">OTP দিয়ে আপনার নম্বর verify করুন</div>
        {devOtp && <div className="card" style={{ background: 'var(--brand-light)', marginBottom: 12 }}>
          <strong>Dev mode OTP:</strong> {devOtp}
        </div>}
        <form onSubmit={onSubmit}>
          <input className="input" placeholder="Phone (if not auto-filled)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <input className="input" placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={6} required />
          {error && <div className="error-text">{error}</div>}
          <button className="btn" disabled={loading}>{loading ? 'Verifying…' : 'Verify'}</button>
        </form>
      </div>
    </div>
  );
}
