'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner } from '@/components/ui';

interface Donation {
  id: number; bloodgroup: string; donatedat?: string; hospitalname?: string;
  donationcenter?: string; component: string; status: string; verifiedat?: string;
  notes?: string; patientname?: string; requestid?: number; createdat: string;
}
interface Cert { id: number; certificatecode: string; certtype: string; title: string; issuedat: string }

export default function HistoryPage() {
  const [history, setHistory] = useState<Donation[]>([]);
  const [certs, setCerts] = useState<Cert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<Donation[]>('/blood/donors/me/history').then(setHistory).catch(() => setHistory([])),
      apiFetch<Cert[]>('/blood/certificates/mine').then(setCerts).catch(() => setCerts([])),
    ]).catch(setError).finally(() => setLoading(false));
  }, []);

  const verified = history.filter((h) => h.status === 'VERIFIED').length;

  return (
    <div>
      <PageHeader title="Donation History" sub="Only verified donations count toward statistics and certificates">
        <Link href="/blood/card" className="btn sm">Donor card</Link>
      </PageHeader>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <strong>{verified}</strong> verified donation{verified === 1 ? '' : 's'} · {history.length} total record{history.length === 1 ? '' : 's'}
            {verified > 0 && verified < 3 && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Tip: wait at least 56 days (8 weeks) between whole-blood donations, and up to a year for platelets/plasma — follow medical guidance.</div>}
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Certificates</h3>
            {certs.length === 0 ? <Empty>No certificates yet — they are issued for verified donors and donations</Empty> : certs.map((c) => (
              <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div><strong>{c.title}</strong><div className="muted" style={{ fontSize: 12 }}>{c.certtype} · {c.certificatecode} · {new Date(c.issuedat).toLocaleDateString()}</div></div>
                <button className="btn sm" onClick={() => window.print()}>Print</button>
              </div>
            ))}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Records</h3>
            {history.length === 0 ? <Empty>No donation records</Empty> : history.map((h) => (
              <div key={h.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <Badge tone="danger">{h.bloodgroup}</Badge> <strong>{h.donatedat ? new Date(h.donatedat).toLocaleDateString() : '—'}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{[h.hospitalname, h.donationcenter].filter(Boolean).join(' · ')}{h.patientname ? ` · for ${h.patientname}` : ''}</div>
                </div>
                <Badge tone={h.status === 'VERIFIED' ? 'ok' : h.status === 'REJECTED' ? 'danger' : 'warn'}>{h.status}</Badge>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
