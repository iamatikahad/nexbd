'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface App { id: number; name: string; description: string; status: string; createdat: string }
interface Key { id: number; label: string; keyprefix: string; scopes: string; lastusedat: string | null; createdat: string }
interface Hook { id: number; url: string; events: string; isactive: number }
interface Usage { totalrequests?: number; requests24h?: number; total?: number }

export default function DevelopersPage() {
  const [tab, setTab] = useState('Apps');
  const [apps, setApps] = useState<App[]>([]);
  const [selApp, setSelApp] = useState<App | null>(null);
  const [keys, setKeys] = useState<Key[]>([]);
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [newKey, setNewKey] = useState('');
  const [appName, setAppName] = useState(''); const [appDesc, setAppDesc] = useState('');
  const [keyLabel, setKeyLabel] = useState(''); const [keyScopes, setKeyScopes] = useState('read');
  const [hookUrl, setHookUrl] = useState(''); const [hookEvents, setHookEvents] = useState('order.created,payment.completed');
  const [createApp, setCreateApp] = useState(false); const [createKey, setCreateKey] = useState(false); const [createHook, setCreateHook] = useState(false);

  function loadApps() {
    setLoading(true); setError(null);
    apiFetch<App[]>('/dev/apps').then(setApps).catch(setError).finally(() => setLoading(false));
  }
  useEffect(loadApps, []); // eslint-disable-line

  function loadAppDetails(app: App) {
    setSelApp(app);
    apiFetch<Key[]>(`/dev/apps/${app.id}/keys`).then(setKeys).catch(() => setKeys([]));
    apiFetch<Hook[]>(`/dev/apps/${app.id}/webhooks`).then(setHooks).catch(() => setHooks([]));
    apiFetch<Usage>(`/dev/apps/${app.id}/usage`).then(setUsage).catch(() => setUsage(null));
  }

  async function mkApp() {
    try { await apiFetch('/dev/apps', { method: 'POST', body: JSON.stringify({ name: appName, description: appDesc }) }); toast('App created'); setCreateApp(false); loadApps(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function mkKey() {
    if (!selApp) return;
    try {
      const res = await apiFetch<{ key?: string; apiKey?: string; secret?: string }>(`/dev/apps/${selApp.id}/keys`, { method: 'POST', body: JSON.stringify({ label: keyLabel, scopes: keyScopes.split(',').map((s) => s.trim()).filter(Boolean) }) });
      setNewKey(res.key ?? res.apiKey ?? res.secret ?? '');
      toast('Key created — copy it now'); loadAppDetails(selApp);
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function mkHook() {
    if (!selApp) return;
    try { await apiFetch(`/dev/apps/${selApp.id}/webhooks`, { method: 'POST', body: JSON.stringify({ url: hookUrl, events: hookEvents.split(',').map((s) => s.trim()).filter(Boolean) }) }); toast('Webhook added'); setCreateHook(false); loadAppDetails(selApp); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function revokeKey(id: number) {
    if (!selApp) return;
    try { await apiFetch(`/dev/apps/${selApp.id}/keys/${id}`, { method: 'DELETE' }); toast('Revoked'); loadAppDetails(selApp); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Developer Platform" sub="API keys, webhooks & usage">
        <button className="btn primary sm" onClick={() => setCreateApp(true)}>New app</button>
      </PageHeader>
      {newKey && <div className="card" style={{ borderColor: 'green', marginBottom: 12 }}><strong>New API key (shown once):</strong><code style={{ display: 'block', wordBreak: 'break-all', marginTop: 6 }}>{newKey}</code></div>}
      <div className="grid-2" style={{ marginTop: 12 }}>
        <div className="card" style={{ padding: 0 }}>
          {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : apps.length === 0 ? <Empty>No apps yet</Empty> : apps.map((a) => (
            <div key={a.id} onClick={() => loadAppDetails(a)} style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', cursor: 'pointer', background: selApp?.id === a.id ? 'var(--bg2, #f3f4f6)' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{a.name}</strong><Badge tone={a.status === 'ACTIVE' ? 'ok' : 'warn'}>{a.status}</Badge></div>
              <div className="muted" style={{ fontSize: 13 }}>{a.description}</div>
            </div>
          ))}
        </div>
        <div>
          {!selApp ? <Empty>Select an app to manage keys & webhooks</Empty> : (
            <>
              {usage && <div className="card" style={{ marginBottom: 12 }}><strong>{selApp.name}</strong> — usage: {JSON.stringify(usage)}</div>}
              <Tabs tabs={[{id:'API Keys',label:'API Keys'},{id:'Webhooks',label:'Webhooks'}]} active={tab} onChange={(t) => setTab(t as 'Apps' | 'API Keys' | 'Webhooks')} />
              {tab === 'API Keys' && (
                <div className="card" style={{ marginTop: 12 }}>
                  <button className="btn primary sm" style={{ marginBottom: 8 }} onClick={() => setCreateKey(true)}>+ New key</button>
                  {keys.length === 0 ? <Empty>No keys</Empty> : keys.map((k) => (
                    <div key={k.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                      <div><strong>{k.label}</strong> <code style={{ fontSize: 12 }}>{k.keyprefix}…</code><div className="muted" style={{ fontSize: 12 }}>scopes: {k.scopes}{k.lastusedat ? ` · used ${new Date(k.lastusedat).toLocaleDateString()}` : ' · never used'}</div></div>
                      <button className="btn sm" onClick={() => revokeKey(k.id)}>Revoke</button>
                    </div>
                  ))}
                </div>
              )}
              {tab === 'Webhooks' && (
                <div className="card" style={{ marginTop: 12 }}>
                  <button className="btn primary sm" style={{ marginBottom: 8 }} onClick={() => setCreateHook(true)}>+ New webhook</button>
                  {hooks.length === 0 ? <Empty>No webhooks</Empty> : hooks.map((h) => (
                    <div key={h.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                      <code style={{ fontSize: 13 }}>{h.url}</code> <Badge tone={h.isactive ? 'ok' : 'muted'}>{h.isactive ? 'active' : 'off'}</Badge>
                      <div className="muted" style={{ fontSize: 12 }}>events: {h.events}</div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <Modal open={createApp} onClose={() => setCreateApp(false)} title="New app">
        <Field label="Name"><input className="input" value={appName} onChange={(e) => setAppName(e.target.value)} /></Field>
        <Field label="Description"><input className="input" value={appDesc} onChange={(e) => setAppDesc(e.target.value)} /></Field>
        <button className="btn primary" onClick={mkApp}>Create</button>
      </Modal>
      <Modal open={createKey} onClose={() => { setCreateKey(false); setKeyLabel(''); }} title="New API key">
        <Field label="Label"><input className="input" value={keyLabel} onChange={(e) => setKeyLabel(e.target.value)} placeholder="e.g. My bot" /></Field>
        <Field label="Scopes (comma-separated)"><input className="input" value={keyScopes} onChange={(e) => setKeyScopes(e.target.value)} /></Field>
        <button className="btn primary" onClick={mkKey}>Generate</button>
      </Modal>
      <Modal open={createHook} onClose={() => setCreateHook(false)} title="New webhook">
        <Field label="Endpoint URL"><input className="input" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} placeholder="https://…" /></Field>
        <Field label="Events"><input className="input" value={hookEvents} onChange={(e) => setHookEvents(e.target.value)} /></Field>
        <button className="btn primary" onClick={mkHook}>Add</button>
      </Modal>
    </div>
  );
}
