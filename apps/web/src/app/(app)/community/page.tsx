'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Community { id: number; name: string; communitytype: string; districtname?: string; upazilaname?: string; memberscount: number; ismember?: number; myrole?: string }
interface Announcement { id: number; title: string; body: string; ispinned: number; createdat: string; authorname: string }
interface Listing { id: number; listingtype: string; title: string; description: string; status: string; authorname: string }

export default function CommunityPage() {
  const [tab, setTab] = useState('Feed');
  const [communities, setCommunities] = useState<Community[]>([]);
  const [active, setActive] = useState<Community | null>(null);
  const [anns, setAnns] = useState<Announcement[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [create, setCreate] = useState(false);
  const [cName, setCName] = useState(''); const [cType, setCType] = useState('DISTRICT'); const [cDist, setCDist] = useState(''); const [cDesc, setCDesc] = useState('');
  const [annForm, setAnnForm] = useState(false); const [aTitle, setATitle] = useState(''); const [aBody, setABody] = useState('');

  function load() {
    setLoading(true); setError(null);
    apiFetch<Community[]>('/community?limit=50').then(setCommunities).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []); // eslint-disable-line

  async function open(c: Community) {
    setActive(c); setAnns([]); setListings([]);
    try {
      const [a, l] = await Promise.all([
        apiFetch<Announcement[]>(`/community/${c.id}/announcements`).catch(() => []),
        apiFetch<Listing[]>(`/community/${c.id}/listings`).catch(() => []),
      ]);
      setAnns(a); setListings(l);
    } catch { /* non-member */ }
  }

  async function join(c: Community) {
    try { await apiFetch(`/community/${c.id}/join`, { method: 'POST', body: '{}' }); toast('Joined'); load(); open({ ...c, ismember: 1 }); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function createComm() {
    try {
      await apiFetch('/community', { method: 'POST', body: JSON.stringify({ name: cName, communityType: cType, districtId: cDist ? +cDist : undefined, description: cDesc || undefined }) });
      toast('Community created'); setCreate(false); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function postAnn() {
    try { await apiFetch(`/community/${active!.id}/announcements`, { method: 'POST', body: JSON.stringify({ title: aTitle, body: aBody }) }); toast('Posted'); setAnnForm(false); setATitle(''); setABody(''); open(active!); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (active) {
    const member = !!active.ismember || !!active.myrole;
    return (
      <div>
        <PageHeader title={active.name} sub={`${active.communitytype} · ${active.districtname ?? ''} · ${active.memberscount} members`}>
          <button className="btn sm" onClick={() => { setActive(null); load(); }}>← All</button>
          {!member ? <button className="btn primary sm" onClick={() => join(active)}>Join</button> : <Badge tone="ok">{active.myrole || 'Member'}</Badge>}
        </PageHeader>
        {!member && <div className="card" style={{ marginTop: 12 }}><Empty>Join this community to see announcements & listings</Empty></div>}
        {member && <Tabs tabs={[{id:'Announcements',label:'Announcements'},{id:'Listings',label:'Listings'}]} active={tab} onChange={setTab} />}
        {member && tab === 'Announcements' && (
          <>
            <button className="btn sm" style={{ margin: '12px 0' }} onClick={() => setAnnForm(true)}>+ Announcement</button>
            <div className="card">
              {anns.length === 0 ? <Empty>No announcements</Empty> : anns.map((a) => (
                <div key={a.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  {a.ispinned ? <Badge tone="warn">Pinned</Badge> : null} <strong>{a.title}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{a.body}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{a.authorname} · {a.createdat ? new Date(a.createdat).toLocaleDateString() : ''}</div>
                </div>
              ))}
            </div>
          </>
        )}
        {member && tab === 'Listings' && (
          <div className="grid-2" style={{ marginTop: 12 }}>
            {listings.length === 0 ? <Empty>No local listings</Empty> : listings.map((l) => (
              <div key={l.id} className="card"><Badge tone="muted">{l.listingtype}</Badge> <strong>{l.title}</strong><div className="muted" style={{ fontSize: 13 }}>{l.description}</div><div className="muted" style={{ fontSize: 12 }}>{l.authorname}</div></div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Community" sub="District & local communities">
        <button className="btn primary sm" onClick={() => setCreate(true)}>New community</button>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {communities.map((c) => (
            <div key={c.id} className="card" style={{ cursor: 'pointer' }} onClick={() => open(c)}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{c.name}</strong><Badge tone={c.ismember ? 'ok' : 'muted'}>{c.ismember ? 'Joined' : `${c.memberscount} members`}</Badge>
              </div>
              <div className="muted" style={{ fontSize: 13 }}>{c.communitytype} · {c.districtname ?? ''}</div>
            </div>
          ))}
        </div>
      )}
      <Modal open={create} onClose={() => setCreate(false)} title="Create community">
        <Field label="Name"><input className="input" value={cName} onChange={(e) => setCName(e.target.value)} /></Field>
        <Field label="Type">
          <select className="input" value={cType} onChange={(e) => setCType(e.target.value)}>
            <option value="DISTRICT">District</option><option value="UPAZILA">Upazila</option><option value="AREA">Local area</option>
          </select>
        </Field>
        <Field label="District ID (optional)"><input className="input" type="number" value={cDist} onChange={(e) => setCDist(e.target.value)} /></Field>
        <Field label="Description"><input className="input" value={cDesc} onChange={(e) => setCDesc(e.target.value)} /></Field>
        <button className="btn primary" onClick={createComm}>Create</button>
      </Modal>
      <Modal open={annForm} onClose={() => setAnnForm(false)} title="New announcement">
        <Field label="Title"><input className="input" value={aTitle} onChange={(e) => setATitle(e.target.value)} /></Field>
        <Field label="Body"><textarea className="input" rows={3} value={aBody} onChange={(e) => setABody(e.target.value)} /></Field>
        <button className="btn primary" onClick={postAnn}>Post</button>
      </Modal>
    </div>
  );
}
