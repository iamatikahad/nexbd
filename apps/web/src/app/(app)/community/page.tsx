'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, toast } from '@/components/ui';
import { Users, MapPin, Megaphone, Store, ArrowLeft, Plus } from 'lucide-react';

interface Community { id: number; name: string; communitytype: string; districtname?: string; upazilaname?: string; memberscount: number; ismember?: number; myrole?: string }
interface Announcement { id: number; title: string; body: string; ispinned: number; createdat: string; authorname: string }
interface Listing { id: number; listingtype: string; title: string; description: string; status: string; authorname: string }

const TYPE_META: Record<string, { icon: any; grad: string; label: string }> = {
  DISTRICT: { icon: MapPin, grad: 'linear-gradient(135deg,#5856D6,#3F3DC8)', label: 'District' },
  UPAZILA: { icon: MapPin, grad: 'linear-gradient(135deg,#32ADE6,#1C7CB8)', label: 'Upazila' },
  AREA: { icon: Users, grad: 'linear-gradient(135deg,#30D158,#1E8E3E)', label: 'Local area' },
};

function TypeBadge({ type }: { type: string }) {
  const m = TYPE_META[type] || TYPE_META.AREA;
  const Icon = m.icon;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: `${m.grad}`, color: '#fff', fontSize: 11, fontWeight: 700 }}>
      <Icon size={11} /> {m.label}
    </span>
  );
}

export default function CommunityPage() {
  const [tab, setTab] = useState('Announcements');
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
    const meta = TYPE_META[active.communitytype] || TYPE_META.AREA;
    const Icon = meta.icon;
    return (
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        {/* detail hero */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
          <div style={{ background: meta.grad, padding: '22px 24px', color: '#fff', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: 'rgba(255,255,255,.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={24} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{active.name}</h2>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 2 }}>{meta.label}{active.districtname ? ` · ${active.districtname}` : ''}{active.upazilaname ? ` · ${active.upazilaname}` : ''}</div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,.18)', padding: '6px 12px', borderRadius: 999, fontSize: 13, fontWeight: 600 }}>
                <Users size={14} /> {active.memberscount} members
              </span>
              <button className="btn sm" style={{ background: 'rgba(255,255,255,.18)', color: '#fff', border: 'none' }} onClick={() => { setActive(null); load(); }}>
                <ArrowLeft size={14} style={{ marginRight: 4, verticalAlign: -2 }} /> All
              </button>
              {!member
                ? <button className="btn sm" style={{ background: '#fff', color: 'var(--brand)' }} onClick={() => join(active)}>Join</button>
                : <Badge tone="ok">{active.myrole || 'Member'}</Badge>}
            </div>
          </div>
        </div>

        {!member && <div className="card" style={{ marginBottom: 16 }}><Empty>Join this community to see announcements & listings</Empty></div>}
        {member && (
          <>
            <div className="tabs" style={{ marginBottom: 14 }}>
              {(['Announcements', 'Listings'] as const).map((t) => (
                <button key={t} className={`tab${tab === t ? ' active' : ''}`} onClick={() => setTab(t)}>{t}</button>
              ))}
            </div>
            {tab === 'Announcements' && (
              <>
                <button className="btn sm" style={{ marginBottom: 12 }} onClick={() => setAnnForm(true)}><Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} /> Announcement</button>
                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  {anns.length === 0 ? <Empty>No announcements</Empty> : anns.map((a) => (
                    <div key={a.id} style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--muted)' }}>
                          <Megaphone size={15} />
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <strong style={{ fontSize: 14 }}>{a.title}</strong>
                            {a.ispinned ? <Badge tone="warn">Pinned</Badge> : null}
                          </div>
                          <div className="muted" style={{ fontSize: 13, marginTop: 3, lineHeight: 1.5 }}>{a.body}</div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{a.authorname} · {a.createdat ? new Date(a.createdat).toLocaleDateString() : ''}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {tab === 'Listings' && (
              <div className="grid-2">
                {listings.length === 0 ? <Empty>No local listings</Empty> : listings.map((l) => (
                  <div key={l.id} className="card">
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                      <Badge tone="muted">{l.listingtype}</Badge>
                      <Badge tone={l.status === 'ACTIVE' ? 'ok' : 'muted'}>{l.status}</Badge>
                    </div>
                    <strong style={{ fontSize: 15 }}>{l.title}</strong>
                    <div className="muted" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.5 }}>{l.description}</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 8 }}><Store size={11} style={{ verticalAlign: -1, marginRight: 4 }} />{l.authorname}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <Modal open={annForm} onClose={() => setAnnForm(false)} title="New announcement">
          <Field label="Title"><input className="input" value={aTitle} onChange={(e) => setATitle(e.target.value)} /></Field>
          <Field label="Body"><textarea className="input" rows={3} value={aBody} onChange={(e) => setABody(e.target.value)} /></Field>
          <button className="btn primary" onClick={postAnn}>Post</button>
        </Modal>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto' }}>
      <PageHeader title="Community" sub="District & local communities — find yours">
        <button className="btn primary sm" onClick={() => setCreate(true)}><Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} /> New community</button>
      </PageHeader>
      {loading ? (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card">
              <div className="skeleton" style={{ height: 16, width: '60%', marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 12, width: '40%', marginBottom: 14 }} />
              <div className="skeleton" style={{ height: 34, borderRadius: 8 }} />
            </div>
          ))}
        </div>
      ) : error ? <ErrorBox error={error} /> : communities.length === 0 ? (
        <div className="card" style={{ padding: '56px 24px', textAlign: 'center', marginTop: 12 }}>
          <Users size={40} style={{ color: 'var(--muted)', opacity: 0.4, marginBottom: 12 }} />
          <div style={{ fontWeight: 700, marginBottom: 4 }}>No communities yet</div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 16 }}>Be the first to create one for your district.</div>
          <button className="btn primary sm" onClick={() => setCreate(true)}>Create community</button>
        </div>
      ) : (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {communities.map((c) => {
            const m = TYPE_META[c.communitytype] || TYPE_META.AREA;
            const Icon = m.icon;
            return (
              <div key={c.id} className="card" style={{ cursor: 'pointer', transition: 'transform .15s, box-shadow .15s' }}
                onClick={() => open(c)}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = ''; }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: m.grad, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>
                    <Icon size={20} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{c.name}</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={11} /> {[c.communitytype, c.districtname, c.upazilaname].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {c.ismember
                    ? <Badge tone="ok">Joined</Badge>
                    : <Badge tone="muted"><Users size={10} style={{ verticalAlign: -1, marginRight: 3 }} />{c.memberscount}</Badge>}
                </div>
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <TypeBadge type={c.communitytype} />
                  <span className="muted" style={{ fontSize: 12 }}>{c.memberscount} members</span>
                </div>
              </div>
            );
          })}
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
    </div>
  );
}
