'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, ErrorBox, Spinner } from '@/components/ui';
import { getSoundPrefs, setSoundPrefs, playOnce, playLoop, stopLoop, type SoundPrefs, type SoundEvent } from '@/lib/sounds';

interface Settings {
  language: string; theme: string; fontSize: string; reducedMotion: boolean; highContrast: boolean;
}

const CONTROL_W = 200;

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [snd, setSnd] = useState<SoundPrefs>(() => getSoundPrefs());

  const SND_ROWS: { key: keyof SoundPrefs; label: string; hint: string; loop?: SoundEvent }[] = [
    { key: 'incomingVideoCall', label: 'Incoming video call', hint: 'Ringtone when someone video-calls you', loop: 'incomingVideoCall' },
    { key: 'outgoingVideoCall', label: 'Outgoing video call', hint: 'Ringback while your video call rings', loop: 'outgoingVideoCall' },
    { key: 'incomingAudioCall', label: 'Incoming audio call', hint: 'Ringtone when someone calls you', loop: 'incomingAudioCall' },
    { key: 'outgoingAudioCall', label: 'Outgoing audio call', hint: 'Ringback while your call rings', loop: 'outgoingAudioCall' },
    { key: 'incomingMessage', label: 'Incoming message', hint: 'Sound for new chat messages' },
    { key: 'outgoingMessage', label: 'Outgoing message', hint: 'Short confirmation when your message sends' },
  ];

  function updSnd(patch: Partial<SoundPrefs>) {
    const next = { ...snd, ...patch };
    setSnd(next); setSoundPrefs(patch);
  }
  function preview(ev: SoundEvent, loop?: boolean) {
    if (loop) { const stop = playLoop(ev); setTimeout(stop, 2500); }
    else playOnce(ev);
  }

  const load = useCallback(async () => {
    try { setSettings(await apiFetch<Settings>('/settings')); }
    catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!settings) return;
    setSaving(true); setError(null); setSaved(false);
    try {
      const res = await apiFetch<Settings>('/settings', { method: 'PUT', body: JSON.stringify(settings) });
      setSettings(res); setSaved(true);
      if (typeof window !== 'undefined') {
        document.documentElement.dataset.theme = res.theme === 'light' ? '' : res.theme;
        localStorage.setItem('nexbd_theme', res.theme);
        document.documentElement.style.fontSize = res.fontSize === 'large' ? '18px' : res.fontSize === 'small' ? '14px' : '';
      }
    } catch (e) { setError(e); }
    finally { setSaving(false); }
  }

  if (loading || !settings) return <Spinner />;

  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '12px 0', borderBottom: '1px solid var(--border)' };
  const labelCol: React.CSSProperties = { fontSize: 14, fontWeight: 500 };
  const hint: React.CSSProperties = { fontSize: 12, color: 'var(--muted)', marginTop: 2, fontWeight: 400 };

  return (
    <div>
      <PageHeader title={"Settings"} />
      <ErrorBox error={error} />
      {saved && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}>Settings saved.</div>}

      <div className="card" style={{ maxWidth: 560 }}>
        <div className="section-title">Preferences</div>

        <div style={row}>
          <div>
            <div style={labelCol}>Language</div>
            <div style={hint}>Interface language</div>
          </div>
          <select className="input" style={{ width: CONTROL_W }} value={settings.language} onChange={(e) => setSettings({ ...settings, language: e.target.value })}>
            <option value="en">English</option>
            <option value="bn">বাংলা (Bengali)</option>
          </select>
        </div>

        <div style={row}>
          <div>
            <div style={labelCol}>Theme</div>
            <div style={hint}>Light, dark, or follow system</div>
          </div>
          <select className="input" style={{ width: CONTROL_W }} value={settings.theme} onChange={(e) => setSettings({ ...settings, theme: e.target.value })}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="auto">Auto</option>
          </select>
        </div>

        <div style={row}>
          <div>
            <div style={labelCol}>Font size</div>
            <div style={hint}>Adjust text size across the app</div>
          </div>
          <select className="input" style={{ width: CONTROL_W }} value={settings.fontSize} onChange={(e) => setSettings({ ...settings, fontSize: e.target.value })}>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </div>

        <div style={row}>
          <div>
            <div style={labelCol}>Reduce motion</div>
            <div style={hint}>Minimize animations and transitions</div>
          </div>
          <label className="check-row" style={{ margin: 0 }}>
            <input type="checkbox" className="switch" checked={settings.reducedMotion} onChange={(e) => setSettings({ ...settings, reducedMotion: e.target.checked })} />
          </label>
        </div>

        <div style={row}>
          <div>
            <div style={labelCol}>High contrast</div>
            <div style={hint}>Increase contrast for readability</div>
          </div>
          <label className="check-row" style={{ margin: 0 }}>
            <input type="checkbox" className="switch" checked={settings.highContrast} onChange={(e) => setSettings({ ...settings, highContrast: e.target.checked })} />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 14 }}>
          <button className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save settings'}</button>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 560, marginTop: 14 }}>
        <div className="section-title">Notification sounds</div>
        <div style={{ ...row, borderBottom: 'none', paddingBottom: 4 }}>
          <div>
            <div style={labelCol}>Master sound</div>
            <div style={hint}>Disable all notification sounds</div>
          </div>
          <input type="checkbox" className="switch" checked={snd.master} onChange={(e) => updSnd({ master: e.target.checked })} />
        </div>
        {SND_ROWS.map((r) => (
          <div key={r.key} style={row}>
            <div>
              <div style={labelCol}>{r.label}</div>
              <div style={hint}>{r.hint}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn ghost sm" onClick={() => preview(r.loop ?? (r.key as SoundEvent))}>Preview</button>
              <input type="checkbox" className="switch" checked={!!snd[r.key]} disabled={!snd.master}
                onChange={(e) => updSnd({ [r.key]: e.target.checked } as Partial<SoundPrefs>)} />
            </div>
          </div>
        ))}
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>Sounds play only while NexBD is open in a browser tab. Background/closed-app alerts need native push (mobile app).</div>
      </div>

      <div className="card" style={{ maxWidth: 560, marginTop: 14 }}>
        <div className="section-title">Legal</div>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Terms of Service and Privacy Policy documents are maintained by the platform team.
          Request the current versions via a support ticket (Help &amp; Support).
        </p>
      </div>
    </div>
  );
}
