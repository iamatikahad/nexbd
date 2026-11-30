'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, statusTone, timeAgo } from '@/components/ui';

interface Privacy {
  profile_visibility: string; last_seen_visibility: string; online_status_visibility: string;
  story_visibility: string; message_requests_from: string;
}
interface Device { id: number; device_id?: string; device_name?: string; platform?: string; last_seen_at?: string; created_at?: string }
interface LoginRow { id: number; device_name?: string; platform?: string; ip_address?: string; login_method?: string; success: number; created_at: string }
interface Session { id: number; deviceId?: string; createdAt: string; expiresAt: string }
interface TotpSetup { secret: string; otpauthUrl: string; enabled: boolean }

const VIS = ['EVERYONE', 'FRIENDS', 'PRIVATE'];

type Tab = 'security' | 'privacy' | 'devices' | 'history' | 'danger';

export default function AccountPage() {
  const [tab, setTab] = useState<Tab>('security');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [history, setHistory] = useState<LoginRow[]>([]);
  const [deleteReason, setDeleteReason] = useState('');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [totp, setTotp] = useState<TotpSetup | null>(null);
  const [totpStatus, setTotpStatus] = useState<{ enabled: boolean } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [deactivatePw, setDeactivatePw] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, d, h, s, t] = await Promise.all([
        apiFetch<Privacy>('/users/me/privacy'),
        apiFetch<Device[]>('/users/me/devices'),
        apiFetch<LoginRow[]>('/users/me/login-history'),
        apiFetch<Session[]>('/auth/sessions'),
        apiFetch<{ enabled: boolean }>('/auth/2fa/status'),
      ]);
      setPrivacy(p); setDevices(d); setHistory(h); setSessions(s); setTotpStatus(t);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function changePassword() {
    setError(null); setNotice(null);
    if (pw.newPassword !== pw.confirm) { setError(new Error('New passwords do not match.')); return; }
    setBusy('pw');
    try {
      await apiFetch('/users/me/change-password', { method: 'POST', body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }) });
      setNotice('Password changed. All other sessions have been signed out.');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function savePrivacy() {
    if (!privacy) return;
    setBusy('privacy'); setError(null); setNotice(null);
    try {
      const { profile_visibility, last_seen_visibility, online_status_visibility, story_visibility, message_requests_from } = privacy;
      await apiFetch('/users/me/privacy', {
        method: 'PUT',
        body: JSON.stringify({
          profileVisibility: profile_visibility,
          lastSeenVisibility: last_seen_visibility,
          onlineStatusVisibility: online_status_visibility,
          storyVisibility: story_visibility,
          messageRequestsFrom: message_requests_from,
        }),
      });
      setNotice('Privacy settings saved.');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function revokeSession(id: number) {
    try { await apiFetch(`/auth/sessions/${id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e); }
  }

  async function revokeOtherSessions() {
    setBusy('sess');
    try {
      await apiFetch('/auth/sessions/revoke-others', { method: 'POST', body: JSON.stringify({ refreshToken: localStorage.getItem('nexbd_refresh') ?? undefined }) });
      setNotice('All other sessions signed out.');
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function setupTotp() {
    setBusy('totp'); setError(null);
    try { setTotp(await apiFetch<TotpSetup>('/auth/2fa/setup', { method: 'POST' })); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function enableTotp() {
    setBusy('totp'); setError(null);
    try {
      await apiFetch('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ otp: totpCode }) });
      setNotice('Two-factor authentication enabled.');
      setTotp(null); setTotpCode('');
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function disableTotp() {
    setBusy('totp'); setError(null);
    try {
      await apiFetch('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code: totpCode || deactivatePw }) });
      setNotice('Two-factor authentication disabled.');
      setTotpCode('');
      await load();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function deactivate() {
    if (!confirm('Deactivate your account? You will be signed out and must log in again to reactivate.')) return;
    setBusy('deact'); setError(null);
    try {
      await apiFetch('/auth/deactivate', { method: 'POST', body: JSON.stringify({ password: deactivatePw }) });
      setNotice('Account deactivated.');
      setDeactivatePw('');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function removeDevice(id: number) {
    try { await apiFetch(`/users/me/devices/${id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e); }
  }

  async function requestDelete() {
    if (!confirm('Submit an account deletion request? An admin will review it. This does not delete immediately.')) return;
    setBusy('del');
    try {
      await apiFetch('/users/me/delete-request', { method: 'POST', body: JSON.stringify({ reason: deleteReason || undefined }) });
      setNotice('Deletion request submitted for admin review.');
      setDeleteReason('');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Digital Identity"} />
      <ErrorBox error={error} />
      {notice && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}><Badge>Done</Badge> {notice}</div>}

      <Tabs tabs={[
        { id: 'security', label: 'Security' },
        { id: 'privacy', label: 'Privacy' },
        { id: 'devices', label: `Devices (${devices.length})` },
        { id: 'history', label: 'Login history' },
        { id: 'danger', label: 'Danger zone' },
      ]} active={tab} onChange={setTab} />

      {tab === 'security' && (
        <div>
          <div className="card" style={{ maxWidth: 480, marginBottom: 14 }}>
            <div className="section-title">Change password</div>
            <div className="form-grid">
              <Field label="Current password"><input className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" /></Field>
              <Field label="New password (min 8 chars)"><input className="input" type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" /></Field>
              <Field label="Confirm new password"><input className="input" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
              <button className="btn" disabled={busy === 'pw' || !pw.currentPassword || pw.newPassword.length < 8 || !pw.confirm} onClick={changePassword}>
                {busy === 'pw' ? 'Changing…' : 'Change password'}
              </button>
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>Changing your password signs out all other devices. Your current session stays active.</p>
          </div>

          <div className="card" style={{ maxWidth: 560, marginBottom: 14 }}>
            <div className="section-title">Two-factor authentication</div>
            {totpStatus?.enabled ? (
              <div>
                <p className="muted" style={{ fontSize: 13 }}>2FA is <strong>enabled</strong>. Enter an authenticator code or your password to disable.</p>
                <div className="form-row">
                  <Field label="Code or password"><input className="input" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} /></Field>
                  <button className="btn ghost" style={{ alignSelf: 'end' }} disabled={busy === 'totp' || (!totpCode && !deactivatePw)} onClick={disableTotp}>Disable 2FA</button>
                </div>
              </div>
            ) : totp ? (
              <div>
                <p className="muted" style={{ fontSize: 13 }}>Add this secret to your authenticator app (e.g. Google Authenticator, Aegis):</p>
                <code style={{ display: 'block', padding: 10, background: 'var(--bg, #f6f8fa)', borderRadius: 8, wordBreak: 'break-all' }}>{totp.secret}</code>
                <p className="muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>{totp.otpauthUrl}</p>
                <div className="form-row">
                  <Field label="Enter 6-digit code"><input className="input" inputMode="numeric" maxLength={6} value={totpCode} onChange={(e) => setTotpCode(e.target.value)} /></Field>
                  <button className="btn" style={{ alignSelf: 'end' }} disabled={busy === 'totp' || totpCode.length !== 6} onClick={enableTotp}>Enable 2FA</button>
                </div>
              </div>
            ) : (
              <div>
                <p className="muted" style={{ fontSize: 13 }}>Protect your account with a TOTP authenticator app.</p>
                <button className="btn ghost" disabled={busy === 'totp'} onClick={setupTotp}>Set up 2FA</button>
              </div>
            )}
          </div>

          <div className="card" style={{ maxWidth: 560 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="section-title" style={{ margin: 0 }}>Active sessions</div>
              {sessions.length > 1 && <button className="btn ghost sm" disabled={busy === 'sess'} onClick={revokeOtherSessions}>Sign out others</button>}
            </div>
            {sessions.map((s) => (
              <div className="list-item" key={s.id}>
                <div className="who">
                  <div className="name">Session #{s.id} {s.deviceId ? `· ${s.deviceId}` : ''}</div>
                  <div className="sub">created {timeAgo(s.createdAt)} · expires {timeAgo(s.expiresAt)}</div>
                </div>
                <button className="btn sm danger" onClick={() => revokeSession(s.id)}>Revoke</button>
              </div>
            ))}
            {sessions.length === 0 && <Empty>No active sessions.</Empty>}
          </div>
        </div>
      )}

      {tab === 'privacy' && privacy && (
        <div className="card" style={{ maxWidth: 560 }}>
          <div className="section-title">Privacy settings</div>
          <div className="form-grid">
            {([
              ['profile_visibility', 'Profile visibility'],
              ['last_seen_visibility', 'Last seen visibility'],
              ['online_status_visibility', 'Online status visibility'],
              ['story_visibility', 'Story visibility'],
              ['message_requests_from', 'Who can message you'],
            ] as [keyof Privacy, string][]).map(([key, label]) => (
              <Field key={key} label={label}>
                <select className="input" value={privacy[key]} onChange={(e) => setPrivacy({ ...privacy, [key]: e.target.value })}>
                  {VIS.map((v) => <option key={v} value={v}>{v.charAt(0) + v.slice(1).toLowerCase()}</option>)}
                </select>
              </Field>
            ))}
            <button className="btn" disabled={busy === 'privacy'} onClick={savePrivacy}>{busy === 'privacy' ? 'Saving…' : 'Save privacy settings'}</button>
          </div>
        </div>
      )}

      {tab === 'devices' && (
        <div className="card">
          {devices.length === 0 && <Empty>No registered devices.</Empty>}
          {devices.map((d) => (
            <div className="list-item" key={d.id}>
              <div className="who">
                <div className="name">{d.device_name || d.device_id || `Device #${d.id}`}</div>
                <div className="sub">{d.platform ?? ''} · last seen {timeAgo(d.last_seen_at ?? d.created_at)}</div>
              </div>
              <button className="btn sm danger" onClick={() => removeDevice(d.id)}>Remove</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'history' && (
        <div className="card">
          {history.length === 0 && <Empty>No login history.</Empty>}
          {history.map((h) => (
            <div className="list-item" key={h.id}>
              <div className="who">
                <div className="name">{h.login_method ?? 'LOGIN'} {h.success ? <Badge>success</Badge> : <Badge tone="danger">failed</Badge>}</div>
                <div className="sub">{h.device_name ?? ''} {h.platform ? `· ${h.platform}` : ''} {h.ip_address ? `· ${h.ip_address}` : ''} · {timeAgo(h.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'danger' && (
        <div className="card" style={{ maxWidth: 560, borderColor: 'var(--danger)' }}>
          <div className="section-title" style={{ color: 'var(--danger)' }}>Delete account</div>
          <p className="muted">Account deletion is reviewed by an administrator — it is not immediate. Your data is soft-deleted and can be restored during the review window.</p>
          <Field label="Reason (optional)"><textarea className="input" rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} /></Field>
          <button className="btn danger" style={{ marginTop: 10 }} disabled={busy === 'del'} onClick={requestDelete}>
            {busy === 'del' ? 'Submitting…' : 'Request account deletion'}
          </button>
        </div>
      )}

      {tab === 'danger' && (
        <div className="card" style={{ maxWidth: 560, borderColor: 'var(--danger)', marginTop: 14 }}>
          <div className="section-title" style={{ color: 'var(--danger)' }}>Deactivate account</div>
          <p className="muted">Deactivation is immediate: your account is suspended and all sessions are revoked. You can log in again later to reactivate.</p>
          <Field label="Confirm with your password"><input className="input" type="password" value={deactivatePw} onChange={(e) => setDeactivatePw(e.target.value)} autoComplete="current-password" /></Field>
          <button className="btn danger" style={{ marginTop: 10 }} disabled={busy === 'deact' || !deactivatePw} onClick={deactivate}>
            {busy === 'deact' ? 'Deactivating…' : 'Deactivate account'}
          </button>
        </div>
      )}
    </div>
  );
}
