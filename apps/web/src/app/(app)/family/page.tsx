'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Family { id: number; name: string; role: string; mystatus?: string; membercount: number; createdat: string }
interface Member { id: number; userid: number; role: string; displayname?: string; username?: string; status: string }
interface Event { id: number; title: string; event_at: string; location: string; createdbyname?: string }
interface Item { id: number; title: string; done: number }

export default function FamilyPage() {
  const [families, setFamilies] = useState<Family[]>([]);
  const [active, setActive] = useState<Family | null>(null);
  const [detail, setDetail] = useState<{ members?: Member[] } | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [tab, setTab] = useState('Members');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [create, setCreate] = useState(false); const [fName, setFName] = useState('');
  const [invite, setInvite] = useState(false); const [invUser, setInvUser] = useState('');
  const [evTitle, setEvTitle] = useState(''); const [evDate, setEvDate] = useState(''); const [evLoc, setEvLoc] = useState('');
  const [itemTitle, setItemTitle] = useState('');

  function load() {
    setLoading(true); setError(null);
    apiFetch<Family[]>('/family/mine').then(setFamilies).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []); // eslint-disable-line

  async function open(f: Family) {
    setActive(f); setDetail(null); setEvents([]); setItems([]);
    try {
      const [d, e, i] = await Promise.all([
        apiFetch<{ members?: Member[] }>(`/family/${f.id}`),
        apiFetch<Event[]>(`/family/${f.id}/events`).catch(() => []),
        apiFetch<Item[]>(`/family/${f.id}/items`).catch(() => []),
      ]);
      setDetail(d); setEvents(e); setItems(i);
    } catch (err) { setError(err); }
  }

  async function createFam() {
    try { await apiFetch('/family', { method: 'POST', body: JSON.stringify({ name: fName }) }); toast('Family created'); setCreate(false); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function inviteMember() {
    try {
      const found = await apiFetch<{ id: number }[]>(`/users/search?q=${encodeURIComponent(invUser)}&limit=1`);
      const uid = found?.[0]?.id;
      if (!uid) { toast('User not found', 'err'); return; }
      await apiFetch(`/family/${active!.id}/invite`, { method: 'POST', body: JSON.stringify({ userId: uid }) });
      toast('Invite sent'); setInvite(false); setInvUser('');
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function addEvent() {
    if (!evTitle.trim() || !evDate) { toast('Title and date required', 'err'); return; }
    try { await apiFetch(`/family/${active!.id}/events`, { method: 'POST', body: JSON.stringify({ title: evTitle, eventAt: new Date(evDate).toISOString(), location: evLoc || undefined }) }); toast('Event added'); setEvTitle(''); setEvDate(''); setEvLoc(''); open(active!); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function addItem() {
    if (!itemTitle.trim()) return;
    try { await apiFetch(`/family/${active!.id}/items`, { method: 'POST', body: JSON.stringify({ title: itemTitle }) }); setItemTitle(''); open(active!); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function toggleItem(id: number) {
    try { await apiFetch(`/family/items/${id}/toggle`, { method: 'POST' }); open(active!); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (active) {
    const members = detail?.members ?? [];
    return (
      <div>
        <PageHeader title={active.name} sub={`Your role: ${active.role} · ${active.membercount} members`}>
          <button className="btn sm" onClick={() => { setActive(null); load(); }}>← Families</button>
          {active.role !== 'MEMBER' && <button className="btn primary sm" onClick={() => setInvite(true)}>Invite</button>}
        </PageHeader>
        <Tabs tabs={[{id:'Members',label:'Members'},{id:'Events',label:'Events'},{id:'Items',label:'Items'}]} active={tab} onChange={setTab} />
        <div style={{ marginTop: 12 }}>
          {tab === 'Members' && (
            <div className="card">
              {members.length === 0 ? <Empty>No members</Empty> : members.map((m) => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div><strong>{m.displayname || m.username || `User ${m.userid}`}</strong>{m.username ? <span className="muted"> @{m.username}</span> : null}</div>
                  <Badge tone={m.role === 'ADMIN' ? 'ok' : 'muted'}>{m.role}</Badge>
                </div>
              ))}
            </div>
          )}
          {tab === 'Events' && (
            <>
              <div className="card" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input className="input" placeholder="Event title" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
                  <input className="input" type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} />
                  <input className="input" placeholder="Location" value={evLoc} onChange={(e) => setEvLoc(e.target.value)} style={{ width: 140 }} />
                  <button className="btn primary sm" onClick={addEvent}>Add</button>
                </div>
              </div>
              <div className="card">
                {events.length === 0 ? <Empty>No events</Empty> : events.map((e) => (
                  <div key={e.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}><strong>{e.title}</strong><div className="muted" style={{ fontSize: 12 }}>{e.event_at ? new Date(e.event_at).toLocaleString() : ''}{e.location ? ` · ${e.location}` : ''}</div></div>
                ))}
              </div>
            </>
          )}
          {tab === 'Items' && (
            <>
              <div className="card" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input" placeholder="Shared item (e.g. documents, keys)" value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} style={{ flex: 1 }} />
                  <button className="btn primary sm" onClick={addItem}>Add</button>
                </div>
              </div>
              <div className="card">
                {items.length === 0 ? <Empty>No shared items</Empty> : items.map((i) => (
                  <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                    <strong style={{ textDecoration: i.done ? 'line-through' : 'none', opacity: i.done ? 0.6 : 1 }}>{i.title}</strong>
                    <button className="btn sm" onClick={() => toggleItem(i.id)}>{i.done ? 'Undo' : 'Done'}</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Family" sub="Family groups, shared events & items">
        <button className="btn primary sm" onClick={() => setCreate(true)}>New family</button>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {families.length === 0 ? <Empty>No families yet</Empty> : families.map((f) => (
            <div key={f.id} className="card" style={{ cursor: 'pointer' }} onClick={() => open(f)}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{f.name}</strong><Badge tone="ok">{f.role}</Badge></div>
              <div className="muted" style={{ fontSize: 13 }}>{f.membercount} members{f.mystatus && f.mystatus !== 'ACTIVE' ? ` · ${f.mystatus}` : ''}</div>
            </div>
          ))}
        </div>
      )}
      <Modal open={create} onClose={() => setCreate(false)} title="Create family">
        <Field label="Family name"><input className="input" value={fName} onChange={(e) => setFName(e.target.value)} /></Field>
        <button className="btn primary" onClick={createFam}>Create</button>
      </Modal>
      <Modal open={invite} onClose={() => setInvite(false)} title="Invite member">
        <Field label="Username or name"><input className="input" value={invUser} onChange={(e) => setInvUser(e.target.value)} placeholder="Search user…" /></Field>
        <button className="btn primary" onClick={inviteMember}>Send invite</button>
      </Modal>
    </div>
  );
}
