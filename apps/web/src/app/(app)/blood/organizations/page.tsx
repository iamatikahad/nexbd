'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, statusTone, timeAgo, toast } from '@/components/ui';

interface Org {
  id: number; name: string; description?: string; phone?: string; email?: string;
  address?: string; districtname?: string; upazilaname?: string; contactperson?: string;
  website?: string; status: string; membercount: number; campcount: number; logomediaid?: number;
}
interface MyMembership { role: string; status: string }
interface Member { id: number; userid: number; role: string; status: string; displayname?: string; joinedat: string }
interface Camp { id: number; title: string; campdate: string; status: string; registered: number }
interface OrgDetail extends Org { members: Member[]; camps: Camp[]; myMembership: MyMembership | null }

export default function OrganizationsPage() {
  const [items, setItems] = useState<Org[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [detail, setDetail] = useState<OrgDetail | null>(null);

  function load(p = page) {
    setLoading(true); setError(null);
    apiFetch<{ items: Org[]; total: number }>(`/blood/orgs?page=${p}&limit=20`)
      .then((r) => { setItems(r.items); setTotal(r.total); setPage(p); })
      .catch(setError).finally(() => setLoading(false));
  }
  useEffect(() => { load(1); }, []);

  async function openDetail(id: number) {
    try { setDetail(await apiFetch<OrgDetail>(`/blood/orgs/${id}`)); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function create() {
    try {
      await apiFetch('/blood/orgs', { method: 'POST', body: JSON.stringify({
        name: form.name, description: form.description || undefined, phone: form.phone || undefined,
        email: form.email || undefined, address: form.address || undefined,
        contactPerson: form.contactPerson || undefined, website: form.website || undefined,
      })});
      toast('Organization submitted for verification'); setCreateOpen(false); setForm({}); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function join(id: number) {
    try { await apiFetch(`/blood/orgs/${id}/join`, { method: 'POST' }); toast('Join request sent'); openDetail(id); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function moderateOrg(id: number, action: string) {
    try { await apiFetch(`/blood/orgs/${id}/${action}`, { method: 'POST' }); toast('Done'); load(); if (detail?.id === id) openDetail(id); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function moderateMember(orgId: number, memberId: number, action: string) {
    try {
      if (action === 'remove') await apiFetch(`/blood/orgs/${orgId}/members/${memberId}`, { method: 'DELETE' });
      else await apiFetch(`/blood/orgs/${orgId}/members/${memberId}/${action}`, { method: 'POST' });
      toast('Done'); openDetail(orgId);
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  const pages = Math.ceil(total / 20);
  const isOrgAdmin = detail?.myMembership?.role === 'ADMIN' && detail.myMembership.status === 'APPROVED';

  return (
    <div>
      <PageHeader title="Volunteer Organizations" sub="Blood donation groups, campaigns and camps">
        <button className="btn primary sm" onClick={() => setCreateOpen(true)}>+ Register org</button>
      </PageHeader>

      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : items.length === 0 ? <Empty>No organizations yet</Empty> : (
        <div className="grid-2">
          {items.map((o) => (
            <div key={o.id} className="card" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
              onClick={() => openDetail(o.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(o.id); } }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>{o.name}</strong>
                <Badge tone={statusTone(o.status)}>{o.status}</Badge>
              </div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{o.districtname ?? ''}{o.contactperson ? ` · ${o.contactperson}` : ''}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{o.membercount} members · {o.campcount} camps</div>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn sm" disabled={page <= 1} onClick={() => load(page - 1)}>← Prev</button>
          <span className="muted">Page {page} of {pages}</span>
          <button className="btn sm" disabled={page >= pages} onClick={() => load(page + 1)}>Next →</button>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register organization" wide>
        <div className="grid-2">
          <Field label="Organization name *"><input className="input" value={String(form.name ?? '')} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Contact person"><input className="input" value={String(form.contactPerson ?? '')} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={String(form.phone ?? '')} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><input className="input" value={String(form.email ?? '')} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Website"><input className="input" value={String(form.website ?? '')} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
          <Field label="Address"><input className="input" value={String(form.address ?? '')} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        </div>
        <Field label="Description"><textarea className="input" rows={3} value={String(form.description ?? '')} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={create}>Submit for verification</button>
          <button className="btn" onClick={() => setCreateOpen(false)}>Cancel</button>
        </div>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.name} wide>
        {detail && (
          <>
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <Badge tone={statusTone(detail.status)}>{detail.status}</Badge>
              {detail.phone && <span className="muted">{detail.phone}</span>}
              {detail.email && <span className="muted">{detail.email}</span>}
            </div>
            {detail.description && <p>{detail.description}</p>}
            <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
              {[detail.upazilaname, detail.districtname, detail.address].filter(Boolean).join(', ')}
            </div>
            {detail.myMembership ? (
              <Badge tone={detail.myMembership.status === 'APPROVED' ? 'ok' : 'warn'}>
                You are {detail.myMembership.role.toLowerCase()} · {detail.myMembership.status}
              </Badge>
            ) : detail.status === 'VERIFIED' ? (
              <button className="btn primary sm" onClick={() => join(detail.id)}>Join organization</button>
            ) : null}

            {isOrgAdmin && (
              <div className="row" style={{ margin: '10px 0', gap: 6 }}>
                {detail.status === 'PENDING' && <span className="muted" style={{ fontSize: 12 }}>Awaiting platform verification</span>}
              </div>
            )}

            <h4>Members</h4>
            {detail.members.length === 0 ? <Empty>No members</Empty> : detail.members.map((m) => (
              <div key={m.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{m.displayname ?? `User #${m.userid}`} <Badge tone="muted">{m.role}</Badge></span>
                <span className="row" style={{ gap: 6 }}>
                  <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                  {isOrgAdmin && m.status === 'PENDING' && (
                    <>
                      <button className="btn sm" onClick={() => moderateMember(detail.id, m.id, 'approve')}>Approve</button>
                      <button className="btn sm" onClick={() => moderateMember(detail.id, m.id, 'reject')}>Reject</button>
                    </>
                  )}
                  {isOrgAdmin && m.status === 'APPROVED' && m.role !== 'ADMIN' && (
                    <button className="btn sm" onClick={() => moderateMember(detail.id, m.id, 'remove')}>Remove</button>
                  )}
                </span>
              </div>
            ))}

            <h4>Camps</h4>
            {detail.camps.length === 0 ? <Empty>No camps</Empty> : detail.camps.map((c) => (
              <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{c.title} <span className="muted" style={{ fontSize: 12 }}>{new Date(c.campdate).toLocaleDateString()}</span></span>
                <Badge tone={statusTone(c.status)}>{c.status} · {c.registered} registered</Badge>
              </div>
            ))}
          </>
        )}
      </Modal>
    </div>
  );
}
