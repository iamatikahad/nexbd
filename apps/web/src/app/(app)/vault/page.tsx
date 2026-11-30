'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, getSignedMediaUrl, Modal, PageHeader, Spinner, toast } from '@/components/ui';

interface Doc { id: number; title: string; doctype: string; mediaid: number; createdat: string; pinned?: number }

const TYPES = ['ID', 'PASSPORT', 'DRIVING_LICENSE', 'BIRTH_CERTIFICATE', 'NID', 'EDUCATION', 'MEDICAL', 'CONTRACT', 'OTHER'];

export default function VaultPage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [add, setAdd] = useState(false);
  const [title, setTitle] = useState(''); const [type, setType] = useState('OTHER'); const [mediaId, setMediaId] = useState('');

  function load() {
    setLoading(true); setError(null);
    apiFetch<Doc[]>('/documents').then(setDocs).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []); // eslint-disable-line

  async function save() {
    if (!title.trim() || !mediaId) { toast('Title and media ID required', 'err'); return; }
    try {
      await apiFetch('/documents', { method: 'POST', body: JSON.stringify({ title, docType: type, mediaId: +mediaId }) });
      toast('Document saved'); setAdd(false); setTitle(''); setMediaId(''); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function remove(id: number) {
    try { await apiFetch(`/documents/${id}`, { method: 'DELETE' }); toast('Deleted'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  return (
    <div>
      <PageHeader title="Document Vault" sub="Private document storage — owner-only access">
        <button className="btn primary sm" onClick={() => setAdd(true)}>+ Add document</button>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="grid-2" style={{ marginTop: 12 }}>
          {docs.length === 0 ? <Empty>No documents yet</Empty> : docs.map((d) => (
            <DocCard key={d.id} doc={d} onDelete={() => remove(d.id)} />
          ))}
        </div>
      )}
      <Modal open={add} onClose={() => setAdd(false)} title="Add document">
        <Field label="Title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Media ID" hint="Upload the file via the existing media pipeline first, then enter its media ID"><input className="input" type="number" value={mediaId} onChange={(e) => setMediaId(e.target.value)} /></Field>
        <button className="btn primary" onClick={save}>Save</button>
      </Modal>
    </div>
  );
}

function DocCard({ doc, onDelete }: { doc: Doc; onDelete: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { getSignedMediaUrl(doc.mediaid).then(setUrl).catch(() => setUrl(null)); }, [doc.mediaid]);
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <strong>{doc.title}</strong><Badge tone="muted">{doc.doctype}</Badge>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{doc.createdat ? new Date(doc.createdat).toLocaleDateString() : ''}</div>
      {url && doc.mediaid ? <img src={url} alt={doc.title} style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 8, marginTop: 8 }} /> : null}
      <button className="btn sm" style={{ marginTop: 8, color: 'red' }} onClick={onDelete}>Delete</button>
    </div>
  );
}
