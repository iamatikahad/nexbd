'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, fmtBdt, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Category { id: number; nameen: string; namebn: string }
interface Provider { id: number; name: string; description: string; categoryname: string; districtname: string; phone: string; ratingavg: number; ratingcount: number }
interface Booking { id: number; servicetitle?: string; service_title?: string; status: string; scheduledat?: string; scheduled_at?: string; address?: string; pricebdt?: number; price_bdt?: number; providername?: string; provider_name?: string }
interface Bill { id: number; billtype?: string; bill_type?: string; providername?: string; provider_name?: string; amount: number; duedate?: string; due_date?: string; status: string; billingmonth?: string; billing_month?: string }
interface MyProvider { id: number; name: string; status: string; categoryname?: string; districtname?: string }

const num = (v: unknown) => (v == null ? undefined : Number(v));

export default function ServicesPage() {
  const [tab, setTab] = useState('Find');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [myProv, setMyProv] = useState<MyProvider | null>(null);
  const [provBookings, setProvBookings] = useState<Booking[]>([]);
  const [catId, setCatId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [book, setBook] = useState<Provider | null>(null);
  const [when, setWhen] = useState(''); const [addr, setAddr] = useState(''); const [title, setTitle] = useState(''); const [price, setPrice] = useState('');
  const [reg, setReg] = useState(false); const [pName, setPName] = useState(''); const [pCat, setPCat] = useState(''); const [pDist, setPDist] = useState(''); const [pPhone, setPPhone] = useState('');

  function load() {
    setLoading(true); setError(null);
    const q = `limit=50${catId ? `&categoryId=${catId}` : ''}${search ? `&search=${encodeURIComponent(search)}` : ''}`;
    Promise.all([
      apiFetch<Provider[]>(`/services/providers?${q}`).then(setProviders),
      apiFetch<Booking[]>('/services/bookings').then(setBookings).catch(() => setBookings([])),
      apiFetch<Bill[]>('/services/bills').then(setBills).catch(() => setBills([])),
      apiFetch<Category[]>('/services/categories').then(setCats).catch(() => setCats([])),
      apiFetch<MyProvider | null>('/services/providers/me').then(setMyProv).catch(() => setMyProv(null)),
      apiFetch<Booking[]>('/services/providers/me/bookings').then(setProvBookings).catch(() => setProvBookings([])),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, []); // eslint-disable-line

  async function submitBook() {
    if (!book || !title.trim()) { toast('Service title required', 'err'); return; }
    try {
      await apiFetch('/services/bookings', { method: 'POST', body: JSON.stringify({ providerId: book.id, serviceTitle: title, scheduledAt: when ? new Date(when).toISOString() : undefined, address: addr || undefined, priceBdt: price ? +price : undefined }) });
      toast('Service booked'); setBook(null); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }
  async function payBill(id: number) {
    try { await apiFetch(`/services/bills/${id}/pay`, { method: 'POST' }); toast('Bill payment recorded'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Payment failed', 'err'); }
  }
  async function regProvider() {
    try {
      await apiFetch('/services/providers', { method: 'POST', body: JSON.stringify({ name: pName, categoryId: pCat ? +pCat : undefined, districtId: pDist ? +pDist : undefined, phone: pPhone || undefined }) });
      toast('Provider registered — pending approval'); setReg(false); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); }
  }

  const bStatus = (b: Booking) => b.status;
  const bWhen = (b: Booking) => b.scheduledat ?? b.scheduled_at;
  const bTitle = (b: Booking) => b.servicetitle ?? b.service_title ?? 'Service';
  const bPrice = (b: Booking) => num(b.pricebdt ?? b.price_bdt);
  const bProv = (b: Booking) => b.providername ?? b.provider_name;
  const billType = (b: Bill) => b.billtype ?? b.bill_type ?? 'BILL';
  const billProv = (b: Bill) => b.providername ?? b.provider_name;
  const billDue = (b: Bill) => b.duedate ?? b.due_date;
  const billMonth = (b: Bill) => b.billingmonth ?? b.billing_month;

  return (
    <div>
      <PageHeader title="Daily Services" sub="Local service providers & utility bills">
        <button className="btn sm" onClick={() => setReg(true)}>Become a provider</button>
      </PageHeader>
      <Tabs tabs={[{id:'Find',label:'Find'},{id:'My Bookings',label:'My Bookings'},{id:'Provider',label:'Provider'},{id:'Bills',label:'Bills'}]} active={tab} onChange={setTab} />
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          {tab === 'Find' && (
            <>
              <div style={{ display: 'flex', gap: 8, margin: '12px 0', flexWrap: 'wrap' }}>
                <select className="input" value={catId} onChange={(e) => setCatId(e.target.value)} style={{ width: 200 }}>
                  <option value="">All categories</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.nameen || c.namebn}</option>)}
                </select>
                <input className="input" placeholder="Search providers…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                <button className="btn sm" onClick={load}>Search</button>
              </div>
              <div className="grid-2">
                {providers.map((p) => (
                  <div key={p.id} className="card">
                    <strong>{p.name}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>{p.categoryname} · {p.districtname}</div>
                    <div className="muted" style={{ fontSize: 12 }}>★ {Number(p.ratingavg ?? 0).toFixed(1)} ({p.ratingcount ?? 0}){p.phone ? ` · ${p.phone}` : ''}</div>
                    <button className="btn primary sm" style={{ marginTop: 8 }} onClick={() => { setBook(p); setWhen(''); setTitle(''); }}>Book</button>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'My Bookings' && (
            <div className="card" style={{ marginTop: 12 }}>
              {bookings.length === 0 ? <Empty>No bookings</Empty> : bookings.map((b) => (
                <div key={b.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <div><strong>{bTitle(b)}</strong><div className="muted" style={{ fontSize: 12 }}>{bProv(b)}{bWhen(b) ? ` · ${new Date(bWhen(b)!).toLocaleString()}` : ''}{b.address ? ` · ${b.address}` : ''}</div></div>
                    <div style={{ textAlign: 'right' }}><Badge tone={bStatus(b) === 'COMPLETED' ? 'ok' : bStatus(b) === 'CANCELLED' ? 'danger' : 'warn'}>{bStatus(b)}</Badge>{bPrice(b) ? <div className="muted" style={{ fontSize: 12 }}>{fmtBdt(bPrice(b))}</div> : null}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab === 'Provider' && (
            <>
              {myProv ? <div className="card" style={{ marginTop: 12 }}><strong>{myProv.name}</strong> <Badge tone={myProv.status === 'ACTIVE' ? 'ok' : 'warn'}>{myProv.status}</Badge><div className="muted" style={{ fontSize: 13 }}>{myProv.categoryname} · {myProv.districtname}</div></div> : <div style={{ marginTop: 12 }}><Empty>No provider profile — register to start</Empty></div>}
              <div className="card" style={{ marginTop: 12 }}>
                {provBookings.length === 0 ? <Empty>No incoming bookings</Empty> : provBookings.map((b) => (
                  <div key={b.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{bTitle(b)}</strong><Badge tone="warn">{bStatus(b)}</Badge></div>
                    <div className="muted" style={{ fontSize: 12 }}>{bWhen(b) ? new Date(bWhen(b)!).toLocaleString() : ''} · {b.address}{bPrice(b) ? ` · ${fmtBdt(bPrice(b))}` : ''}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'Bills' && (
            <div className="card" style={{ marginTop: 12 }}>
              {bills.length === 0 ? <Empty>No utility bills</Empty> : bills.map((b) => (
                <div key={b.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <div><strong>{billType(b).replace('_', ' ')}</strong>{billProv(b) ? <span className="muted"> · {billProv(b)}</span> : null}<div className="muted" style={{ fontSize: 12 }}>{billMonth(b) || ''}{billDue(b) ? ` · due ${billDue(b)}` : ''}</div></div>
                    <div style={{ textAlign: 'right' }}><strong>{fmtBdt(b.amount)}</strong> <Badge tone={b.status === 'PAID' ? 'ok' : 'warn'}>{b.status}</Badge>{b.status !== 'PAID' && <button className="btn sm" style={{ marginLeft: 6 }} onClick={() => payBill(b.id)}>Pay</button>}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <Modal open={!!book} onClose={() => setBook(null)} title={`Book — ${book?.name ?? ''}`}>
        <Field label="Service"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. AC repair, deep cleaning" /></Field>
        <Field label="Scheduled at"><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <Field label="Address"><input className="input" value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
        <Field label="Agreed price (৳, optional)"><input className="input" type="number" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
        <button className="btn primary" onClick={submitBook}>Confirm booking</button>
      </Modal>
      <Modal open={reg} onClose={() => setReg(false)} title="Become a service provider">
        <Field label="Business name"><input className="input" value={pName} onChange={(e) => setPName(e.target.value)} /></Field>
        <Field label="Category"><select className="input" value={pCat} onChange={(e) => setPCat(e.target.value)}><option value="">Select…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.nameen || c.namebn}</option>)}</select></Field>
        <Field label="District ID"><input className="input" type="number" value={pDist} onChange={(e) => setPDist(e.target.value)} placeholder="e.g. 1" /></Field>
        <Field label="Phone"><input className="input" value={pPhone} onChange={(e) => setPPhone(e.target.value)} /></Field>
        <button className="btn primary" onClick={regProvider}>Register</button>
      </Modal>
    </div>
  );
}
