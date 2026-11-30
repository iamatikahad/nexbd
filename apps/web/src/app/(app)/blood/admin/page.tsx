'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, Stat, statusTone, timeAgo, toast } from '@/components/ui';

interface AdminStats {
  stats: Record<string, number>;
  bloodGroupDistribution: { bloodGroup: string; count: number }[];
  topDistricts: { district: string; count: number }[];
  monthlyDonations: { month: string; count: number }[];
}
interface DonorRow { id: number; userid: number; bloodgroup: string; status: string; availability: string; displayname?: string; fullname?: string; phone?: string; email?: string; districtname?: string; donationcount: number; createdat: string }
interface DonationRow { id: number; donorid: number; requestid?: number; bloodgroup: string; donatedat?: string; hospitalname?: string; status: string; donorname?: string; patientname?: string }
interface RequestRow { id: number; patientname: string; bloodgroup: string; status: string; isemergency: number; hospitalname?: string; requestername?: string; createdat: string }
interface AuditRow { id: number; actorname?: string; action: string; entity: string; entityid?: number; details?: string; createdat: string }

const TABS = ['Overview', 'Donors', 'Requests', 'Donations', 'Audit', 'Reports'];

export default function BloodAdminPage() {
  const [tab, setTab] = useState('Overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [donors, setDonors] = useState<DonorRow[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [donations, setDonations] = useState<DonationRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [denied, setDenied] = useState(false);

  function load() {
    setLoading(true); setError(null);
    apiFetch<AdminStats>('/blood/admin/stats').then(setStats).catch((e) => {
      setDenied(true); setError(e);
    }).finally(() => setLoading(false));
  }
  useEffect(load, []);

  useEffect(() => {
    if (denied) return;
    if (tab === 'Donors') apiFetch<{ items: DonorRow[] }>('/blood/admin/donors?limit=100').then((r) => setDonors(r.items)).catch(() => {});
    if (tab === 'Requests') apiFetch<RequestRow[]>('/blood/admin/requests').then(setRequests).catch(() => {});
    if (tab === 'Donations') apiFetch<DonationRow[]>('/blood/admin/donations').then(setDonations).catch(() => {});
    if (tab === 'Audit') apiFetch<AuditRow[]>('/blood/admin/audit?limit=100').then(setAudit).catch(() => {});
  }, [tab, denied]);

  async function moderateDonor(id: number, action: string) {
    const notes = action === 'reject' || action === 'suspend' ? window.prompt('Reason (optional):') ?? '' : undefined;
    try {
      await apiFetch(`/blood/admin/donors/${id}/${action}`, { method: 'POST', body: JSON.stringify({ notes }) });
      toast('Done'); apiFetch<{ items: DonorRow[] }>('/blood/admin/donors?limit=100').then((r) => setDonors(r.items));
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function moderateDonation(id: number, action: string) {
    try {
      await apiFetch(`/blood/donations/${id}/${action}`, { method: 'POST', body: '{}' });
      toast('Done'); apiFetch<DonationRow[]>('/blood/admin/donations').then(setDonations);
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  async function downloadReport() {
    const from = window.prompt('From date (YYYY-MM-DD):');
    if (!from) return;
    const to = window.prompt('To date (YYYY-MM-DD):') ?? from;
    const bg = window.prompt('Blood group filter (optional, e.g. O+):') ?? '';
    try {
      const rows = await apiFetch<Record<string, unknown>[]>(`/blood/admin/reports/donations?from=${from}&to=${to}${bg ? `&bloodGroup=${bg}` : ''}`);
      const header = 'id,donorId,bloodGroup,donatedAt,hospitalName,donationCenter,component,status,donorName,donorPhone';
      const csv = [header, ...rows.map((r) => [r.id, r.donorid, r.bloodgroup, r.donatedat, r.hospitalname, r.donationcenter, r.component, r.status, r.donorname, r.donorphone].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `blood-donations-${from}-${to}.csv`;
      a.click();
      toast('Report downloaded');
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  if (loading) return <div><PageHeader title="Blood Admin" /><Spinner /></div>;
  if (denied) return <div><PageHeader title="Blood Admin" /><ErrorBox error={error} /><p className="muted">This area requires an admin account.</p></div>;

  const s = stats?.stats ?? {};

  return (
    <div>
      <PageHeader title="Blood Administration" sub="Moderation, verification & reports">
        <div className="tabs" style={{ margin: 0 }}>
          {TABS.map((t) => <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
        </div>
      </PageHeader>

      {tab === 'Overview' && stats && (
        <>
          <div className="grid-4" style={{ marginBottom: 16 }}>
            <Stat label="Total donors" value={s.totaldonors ?? 0} />
            <Stat label="Verified" value={s.verifieddonors ?? 0} />
            <Stat label="Pending review" value={s.pendingdonors ?? 0} />
            <Stat label="Available" value={s.availabledonors ?? 0} />
            <Stat label="Requests" value={s.totalrequests ?? 0} />
            <Stat label="Pending requests" value={s.pendingrequests ?? 0} />
            <Stat label="Emergencies" value={s.emergencyrequests ?? 0} />
            <Stat label="Verified donations" value={s.verifieddonations ?? 0} />
            <Stat label="Organizations" value={s.organizations ?? 0} />
            <Stat label="Pending orgs" value={s.pendingorgs ?? 0} />
            <Stat label="Blood banks" value={s.bloodbanks ?? 0} />
            <Stat label="Available units" value={s.availableunits ?? 0} />
            <Stat label="Expiring ≤7d" value={s.expiringunits ?? 0} />
            <Stat label="Pending camps" value={s.pendingcamps ?? 0} />
          </div>
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Donors by group</h3>
              {stats.bloodGroupDistribution.map((g) => <Badge key={g.bloodGroup} tone="muted" >{g.bloodGroup}: {g.count}</Badge>)}
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Top districts</h3>
              {stats.topDistricts.map((d) => <div key={d.district} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}><span>{d.district}</span><strong>{d.count}</strong></div>)}
            </div>
          </div>
        </>
      )}

      {tab === 'Donors' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Donor verification queue</h3>
          {donors.length === 0 ? <Empty>No donors</Empty> : donors.map((d) => (
            <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
              <div>
                <strong>{d.fullname || d.displayname || `User #${d.userid}`}</strong> <Badge tone="danger">{d.bloodgroup}</Badge>
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                <div className="muted" style={{ fontSize: 12 }}>{[d.districtname, d.phone, d.email].filter(Boolean).join(' · ')} · {d.donationcount} donations · joined {timeAgo(d.createdat)}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {d.status !== 'VERIFIED' && <button className="btn sm" onClick={() => moderateDonor(d.id, 'verify')}>Verify</button>}
                {d.status !== 'REJECTED' && <button className="btn sm" onClick={() => moderateDonor(d.id, 'reject')}>Reject</button>}
                {d.status !== 'SUSPENDED' && d.status === 'VERIFIED' && <button className="btn sm" onClick={() => moderateDonor(d.id, 'suspend')}>Suspend</button>}
                {(d.status === 'SUSPENDED' || d.status === 'REJECTED') && <button className="btn sm" onClick={() => moderateDonor(d.id, 'restore')}>Restore</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'Requests' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>All requests</h3>
          {requests.length === 0 ? <Empty>No requests</Empty> : requests.map((r) => (
            <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <strong>#{r.id}</strong> {r.patientname} <Badge tone="danger">{r.bloodgroup}</Badge> ×{r.isemergency ? <Badge tone="warn">EMERGENCY</Badge> : null}
                <div className="muted" style={{ fontSize: 12 }}>{r.hospitalname ?? ''} · {r.requestername ?? ''} · {timeAgo(r.createdat)}</div>
              </div>
              <Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
            </div>
          ))}
        </div>
      )}

      {tab === 'Donations' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Donation verification queue</h3>
          {donations.length === 0 ? <Empty>No donation records</Empty> : donations.map((d) => (
            <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <strong>#{d.id}</strong> {d.donorname ?? `Donor #${d.donorid}`} <Badge tone="danger">{d.bloodgroup}</Badge>
                <div className="muted" style={{ fontSize: 12 }}>{d.hospitalname ?? ''}{d.patientname ? ` · for ${d.patientname}` : ''} · {d.donatedat ? new Date(d.donatedat).toLocaleDateString() : ''}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                {d.status === 'PENDING' && (
                  <>
                    <button className="btn sm" onClick={() => moderateDonation(d.id, 'verify')}>Verify</button>
                    <button className="btn sm" onClick={() => moderateDonation(d.id, 'reject')}>Reject</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'Audit' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Audit log</h3>
          {audit.length === 0 ? <Empty>No audit entries</Empty> : audit.map((a) => (
            <div key={a.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span><strong>{a.action}</strong> <span className="muted">{a.entity}#{a.entityid ?? ''}</span>{a.details ? <span className="muted"> — {a.details}</span> : null}</span>
              <span className="muted" style={{ fontSize: 11 }}>{a.actorname ?? 'system'} · {timeAgo(a.createdat)}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'Reports' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h3 style={{ marginTop: 0 }}>Donation reports</h3>
          <p className="muted">Download verified donation records as CSV for a date range.</p>
          <button className="btn primary" onClick={downloadReport}>Download CSV report</button>
          {stats && (
            <div style={{ marginTop: 16 }}>
              <h4>Monthly verified donations</h4>
              {stats.monthlyDonations.length === 0 ? <Empty>No data</Empty> : stats.monthlyDonations.map((m) => (
                <div key={m.month} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
                  <span>{m.month}</span><strong>{m.count}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
