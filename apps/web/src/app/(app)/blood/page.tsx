'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, statusTone, timeAgo } from '@/components/ui';
import { Icon } from '@/components/icons';

interface Dashboard {
  isAdmin: boolean;
  isDonor: boolean;
  donor: { id: number; bloodGroup: string; availability: string; status: string; verifiedDonationCount: number } | null;
  totals: Record<string, number>;
  bloodGroupDistribution: { bloodGroup: string; count: number }[];
  myRequests: { id: number; patientname: string; bloodgroup: string; status: string; isemergency: number; requireddate: string | null; createdat: string }[];
  myResponses: { requestid: number; patientname: string; bloodgroup: string; response: string; requeststatus: string; respondedat: string }[];
  upcomingCamps: { id: number; title: string; campdate: string; venue: string; districtname: string; orgname: string; registered: number; capacity: number }[];
  recentRequests: { id: number; patientname: string; bloodgroup: string; status: string; isemergency: number; createdat: string }[];
}

const LINKS = [
  { href: '/blood/profile', label: 'Donor Profile', desc: 'Register, availability & privacy', icon: 'user' },
  { href: '/blood/donors', label: 'Find Donors', desc: 'Search & recommendations', icon: 'users' },
  { href: '/blood/requests', label: 'Blood Requests', desc: 'Create & track requests', icon: 'filetext' },
  { href: '/blood/history', label: 'My Donations', desc: 'History & certificates', icon: 'award' },
  { href: '/blood/organizations', label: 'Organizations', desc: 'Volunteer groups & camps', icon: 'usersround' },
  { href: '/blood/camps', label: 'Donation Camps', desc: 'Upcoming camps', icon: 'calendar' },
  { href: '/blood/hospitals', label: 'Hospital Portal', desc: 'Staff dashboard', icon: 'stetho' },
  { href: '/blood/bloodbanks', label: 'Blood Banks', desc: 'Inventory & units', icon: 'droplet' },
  { href: '/blood/ambulance', label: 'Ambulance', desc: 'Coordination', icon: 'ambulance' },
  { href: '/blood/card', label: 'Donor Card', desc: 'QR card & verification', icon: 'card' },
  { href: '/blood/admin', label: 'Admin', desc: 'Moderation & reports', icon: 'shieldcheck', admin: true },
];

const STATS = [
  { key: 'totalDonors', label: 'Registered donors', icon: 'users', color: 'var(--brand)' },
  { key: 'verifiedDonors', label: 'Verified donors', icon: 'checkcircle', color: '#22c55e' },
  { key: 'availableDonors', label: 'Available now', icon: 'heart', color: '#ef4444' },
  { key: 'activeRequests', label: 'Active requests', icon: 'filetext', color: '#f59e0b' },
  { key: 'emergencyRequests', label: 'Emergency requests', icon: 'alerttriangle', color: '#dc2626' },
  { key: 'completedRequests', label: 'Completed', icon: 'check', color: '#22c55e' },
  { key: 'verifiedDonations', label: 'Verified donations', icon: 'star', color: '#8b5cf6' },
  { key: 'upcomingCamps', label: 'Upcoming camps', icon: 'calendar', color: '#06b6d4' },
];

export default function BloodDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Dashboard>('/blood/dashboard')
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader title="Blood Donation" sub="Find donors, request blood, track donations — free for every NexBD member">
        {!data?.isDonor && <Link href="/blood/profile" className="btn primary sm">Become a donor</Link>}
        <Link href="/blood/requests/new" className="btn sm">+ New request</Link>
      </PageHeader>

      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : data ? (
        <>
          {data.donor && (
            <div className="card donor-status-card" style={{ marginBottom: 20 }}>
              <div className="row" style={{ gap: 16, alignItems: 'center' }}>
                <div className="donor-badge" style={{ background: 'var(--brand)', color: '#fff', padding: '8px 16px', borderRadius: 20, fontWeight: 700, fontSize: 16 }}>
                  {data.donor.bloodGroup}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>You are a blood donor</div>
                  <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                    {data.donor.availability.replace(/_/g, ' ').toLowerCase()} · {data.donor.verifiedDonationCount} verified donations
                  </div>
                </div>
                <Badge tone={data.donor.status === 'VERIFIED' ? 'ok' : 'warn'}>
                  {data.donor.status}
                </Badge>
              </div>
            </div>
          )}

          <div className="stats-grid" style={{ marginBottom: 24 }}>
            {STATS.map((stat) => (
              <div key={stat.key} className="stat-card">
                <div className="stat-icon" style={{ color: stat.color }}>
                  <Icon name={stat.icon} size={24} />
                </div>
                <div className="stat-value">{data.totals[stat.key] ?? 0}</div>
                <div className="stat-label">{stat.label}</div>
              </div>
            ))}
          </div>

          {data.bloodGroupDistribution.length > 0 && (
            <div className="card" style={{ marginBottom: 20 }}>
              <h3 style={{ marginTop: 0, marginBottom: 16 }}>Donors by blood group</h3>
              <div className="blood-group-grid">
                {data.bloodGroupDistribution.map((g) => (
                  <div key={g.bloodGroup} className="blood-group-item">
                    <div className="blood-group-badge">{g.bloodGroup}</div>
                    <div className="blood-group-count">{g.count}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginBottom: 20 }}>
            <div className="card">
              <div className="card-header">
                <h3 style={{ margin: 0 }}>My requests</h3>
                <Link href="/blood/requests" className="btn ghost sm">View all</Link>
              </div>
              {data.myRequests.length === 0 ? (
                <Empty>No requests yet</Empty>
              ) : (
                <div className="request-list">
                  {data.myRequests.map((r) => (
                    <Link key={r.id} href={`/blood/requests/${r.id}`} className="request-item">
                      <div className="request-main">
                        <span className="request-id">#{r.id}</span>
                        <span className="request-name">{r.patientname}</span>
                        <Badge tone="danger">{r.bloodgroup}</Badge>
                        {r.isemergency && <Badge tone="warn">EMERGENCY</Badge>}
                      </div>
                      <Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="card">
              <div className="card-header">
                <h3 style={{ margin: 0 }}>My donor responses</h3>
                <Link href="/blood/requests" className="btn ghost sm">View all</Link>
              </div>
              {data.myResponses.length === 0 ? (
                <Empty>No responses yet</Empty>
              ) : (
                <div className="request-list">
                  {data.myResponses.map((r) => (
                    <Link key={r.requestid} href={`/blood/requests/${r.requestid}`} className="request-item">
                      <div className="request-main">
                        <span className="request-id">#{r.requestid}</span>
                        <span className="request-name">{r.patientname}</span>
                        <Badge tone="danger">{r.bloodgroup}</Badge>
                      </div>
                      <span className="muted" style={{ fontSize: 12 }}>{r.response} · {timeAgo(r.respondedat)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: 20 }}>
            <div className="card">
              <div className="card-header">
                <h3 style={{ margin: 0 }}>Upcoming donation camps</h3>
                <Link href="/blood/camps" className="btn ghost sm">View all</Link>
              </div>
              {data.upcomingCamps.length === 0 ? (
                <Empty>No upcoming camps</Empty>
              ) : (
                <div className="camp-list">
                  {data.upcomingCamps.map((c) => (
                    <Link key={c.id} href="/blood/camps" className="camp-item">
                      <div>
                        <div style={{ fontWeight: 600 }}>{c.title}</div>
                        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                          {new Date(c.campdate).toLocaleDateString()} · {c.venue ?? c.districtname ?? ''} · {c.orgname ?? ''}
                        </div>
                      </div>
                      <Badge tone="muted">{c.registered}/{c.capacity ?? '∞'} registered</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {data.isAdmin && data.recentRequests.length > 0 && (
              <div className="card">
                <div className="card-header">
                  <h3 style={{ margin: 0 }}>Recent requests</h3>
                  <Link href="/blood/requests" className="btn ghost sm">View all</Link>
                </div>
                <div className="request-list">
                  {data.recentRequests.map((r) => (
                    <Link key={r.id} href={`/blood/requests/${r.id}`} className="request-item">
                      <div className="request-main">
                        <span className="request-id">#{r.id}</span>
                        <span className="request-name">{r.patientname}</span>
                        <Badge tone="danger">{r.bloodgroup}</Badge>
                        {r.isemergency && <Badge tone="warn">EMERGENCY</Badge>}
                      </div>
                      <Badge tone={statusTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, marginBottom: 16 }}>Blood module</h3>
            <div className="module-links">
              {LINKS.filter((l) => !l.admin || data.isAdmin).map((l) => (
                <Link key={l.href} href={l.href} className="module-link-card">
                  <div className="module-link-icon" style={{ background: 'var(--brand-light)', color: 'var(--brand-dark)' }}>
                    <Icon name={l.icon} size={20} />
                  </div>
                  <div className="module-link-content">
                    <div className="module-link-title">{l.label}</div>
                    <div className="module-link-desc">{l.desc}</div>
                  </div>
                  <Icon name="arrowright" size={16} className="module-link-arrow" />
                </Link>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
